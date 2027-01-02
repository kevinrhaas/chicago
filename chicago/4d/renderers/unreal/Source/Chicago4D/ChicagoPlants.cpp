#include "ChicagoPlants.h"
#include "Async/Async.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "HAL/IConsoleManager.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

namespace {
constexpr int32 TileM = 200;
constexpr uint32 Magic = 0x4C504843;	// "CHPL"
constexpr int32 UprightBytes = 12, LeaningBytes = 15, RingBytes = 2, RunBytes = 4;
/** A patch is asked for a little before it is needed and let go a little after, so that turning back moves nothing. */
constexpr float EarlyM = 6.f, LateM = 14.f, LookAgainM = 2.f;
constexpr int32 AtOnce = 6;	// patches being unpacked or waiting to stand

TAutoConsoleVariable<float> CVarBudget(TEXT("chicago.Plants.BudgetMs"), 0.8f, TEXT("Milliseconds of a frame that may go into standing up or taking away ground plants."));
TAutoConsoleVariable<int32> CVarShown(TEXT("chicago.Plants"), 1, TEXT("0 takes the ground plants away and keeps them away."));

template <typename T> T Take(const uint8*& P) { T V; FMemory::Memcpy(&V, P, sizeof(T)); P += sizeof(T); return V; }
/** A turn in 32 bits: which of its four parts is the largest, and the other three in ten bits each. */
FQuat Turn(uint32 V) {
	double Q[4], Rest = 1.0;
	const int32 Most = V >> 30;
	for (int32 I = 0, Shift = 20; I < 4; ++I) {
		if (I == Most) continue;
		Q[I] = (((V >> Shift) & 1023) / 1023.0 * 2 - 1) * UE_DOUBLE_INV_SQRT_2;
		Rest -= Q[I] * Q[I];
		Shift -= 10;
	}
	Q[Most] = FMath::Sqrt(FMath::Max(0.0, Rest));
	return FQuat(-Q[0], -Q[2], -Q[1], Q[3]);	// the web's east, up, south to Unreal's east, south, up
}
FString FileOf(const FString& Year, const FIntPoint& Tile) {
	return FPaths::ProjectContentDir() / TEXT("ChicagoData/Plants") / Year / FString::Printf(TEXT("e%d_n%d.bin"), Tile.X, Tile.Y);
}
/** What stands after the colon of "name:value", or nothing. */
FString Said(const TArray<FName>& Tags, const TCHAR* Name) {
	for (const FName& Tag : Tags) { FString Left, Right; if (Tag.ToString().Split(TEXT(":"), &Left, &Right) && Left == Name) return Right; }
	return FString();
}
/** Metres from a point to the nearest edge of a square, 0 inside it. */
double Off(const FVector2D& Eye, double E, double N, double Side) {
	return FVector2D::Distance(Eye, FVector2D(FMath::Clamp(Eye.X, E, E + Side), FMath::Clamp(Eye.Y, N, N + Side)));
}
}

/* ---- the packed file ---- */

TSharedPtr<FChicagoPlantTile> FChicagoPlantTile::Read(TArray64<uint8>&& Bytes, FString& OutError) {
	TSharedPtr<FChicagoPlantTile> T = MakeShared<FChicagoPlantTile>();
	T->Data = MoveTemp(Bytes);
	const int64 Size = T->Data.Num();
	FMemoryReaderView In(MakeMemoryView(T->Data));
	uint32 M = 0, Version = 0, Bands = 0, Shapes = 0;
	In << M << Version;
	if (Size < 40 || M != Magic || Version != 2) { OutError = TEXT("not a plants file of version 2"); return nullptr; }
	In << T->East << T->North << T->Side << T->CellM << Bands << Shapes;
	if (In.IsError() || T->Side < 1 || T->Side > 100 || T->Side * T->CellM != TileM || Bands < 1 || Bands > 8 || Shapes > 65535) { OutError = TEXT("its header is damaged"); return nullptr; }
	T->Reach.SetNumZeroed(Bands);
	for (float& R : T->Reach) In << R;
	T->Shapes.SetNum(Shapes);
	for (FShape& S : T->Shapes) {
		uint32 Length = 0;
		In << Length;
		if (In.IsError() || Length > 200 || In.Tell() + Length > Size) { OutError = TEXT("its list of shapes is damaged"); return nullptr; }
		S.Id = FString::ConstructFromPtrSize(reinterpret_cast<const UTF8CHAR*>(T->Data.GetData() + In.Tell()), Length);
		In.Seek(In.Tell() + Length);
		In << S.Wide[0] << S.Wide[1] << S.High[0] << S.High[1] << S.TintMost << S.How;
	}
	T->Patches.SetNum(Bands * T->Side * T->Side);
	for (FPatch& P : T->Patches) {
		In << P.At << P.Bytes << P.Plants;
		if (In.IsError() || int64(P.At) + P.Bytes > Size) { OutError = TEXT("a patch lies outside the file"); return nullptr; }
	}
	return T;
}

bool FChicagoPlantTile::Unpack(int32 Patch, TArray<FChicagoPlantRun>& Out) const {
	const FPatch& P = Patches[Patch];
	if (!P.Plants) return true;
	const uint8 *At = Data.GetData() + P.At, *End = At + P.Bytes;
	if (P.Bytes < 8) return false;
	const float Foot = Take<float>(At);
	const uint32 Runs = Take<uint32>(At);
	if (End - At < int64(Runs) * RunBytes) return false;
	const int32 Cell = Patch % (Side * Side);
	const double E0 = East + (Cell % Side) * CellM, N0 = North + (Cell / Side) * CellM;
	const uint8* Row = At + int64(Runs) * RunBytes;
	uint32 All = 0;
	Out.Reserve(Runs);
	for (uint32 R = 0; R < Runs; ++R) {
		const uint16 Shape = Take<uint16>(At), Count = Take<uint16>(At);
		if (Shape >= Shapes.Num()) return false;
		const FShape& S = Shapes[Shape];
		if (End - Row < int64(Count) * ((S.Leans() ? LeaningBytes : UprightBytes) + (S.Rings() ? RingBytes : 0))) return false;
		FChicagoPlantRun& Run = Out.AddDefaulted_GetRef();
		Run.Shape = Shape;
		Run.At.Reserve(Count);
		Run.Tint.Reserve(Count * (S.Rings() ? 5 : 3));
		for (uint16 I = 0; I < Count; ++I) {
			const double E = E0 + Take<uint16>(Row) / 65535.0 * CellM;
			const double N = N0 + Take<uint16>(Row) / 65535.0 * CellM;
			const double Up = Foot + Take<uint16>(Row) * 0.001;
			const FQuat Q = S.Leans() ? Turn(Take<uint32>(Row)) : FQuat(FVector::UpVector, -UE_DOUBLE_TWO_PI * Take<uint8>(Row) / 256);
			const float Wide = FMath::Lerp(S.Wide[0], S.Wide[1], Take<uint8>(Row) / 255.f);
			const float High = FMath::Lerp(S.High[0], S.High[1], Take<uint8>(Row) / 255.f);
			Run.At.Emplace(Q, FVector(E * 100, -N * 100, Up * 100), FVector(Wide, Wide, High));
			for (int32 C = 0; C < 3; ++C) { const float V = Take<uint8>(Row) / 255.f; Run.Tint.Add(V * V * S.TintMost); }
			if (S.Rings()) { Run.Tint.Add(Take<uint8>(Row)); Run.Tint.Add(Take<uint8>(Row)); }
		}
		All += Count;
	}
	return All == P.Plants && Row == End;
}

/* ---- what stands round the visitor ---- */

void UChicagoPlants::OnWorldBeginPlay(UWorld& World) {
	Super::OnWorldBeginPlay(World);
	Unpacked = MakeShared<TQueue<TSharedPtr<FUnpacked>, EQueueMode::Mpsc>>();
	Arrived = MakeShared<TQueue<FArrived, EQueueMode::Mpsc>>();
}

void UChicagoPlants::Deinitialize() {
	// Work under way keeps its queue and its file alive by itself.
	Tiles.Empty();
	Here.Empty();
	Ready.Empty();
	Meshes.Empty();
	Arrived.Reset();
	Unpacked.Reset();
	Super::Deinitialize();
}

void UChicagoPlants::Search(UWorld& World) {
	bSearched = true;
	FParse::Value(FCommandLine::Get(), TEXT("ChicagoPlantsCheck="), CheckM);
	for (TActorIterator<AActor> It(&World); It; ++It) {
		if (!It->ActorHasTag(TEXT("ChicagoPlants"))) continue;
		Year = Said(It->Tags, TEXT("year"));
		TInlineComponentArray<UInstancedStaticMeshComponent*> Found(*It);
		for (UInstancedStaticMeshComponent* C : Found) {
			const FString Shape = Said(C->ComponentTags, TEXT("plant"));
			if (!Shape.IsEmpty()) MeshOf.Add(Shape, Meshes.Add(C));
		}
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLANTS year=%s shapes=%d"), *Year, Meshes.Num());
		break;
	}
}

UChicagoPlants::FTile& UChicagoPlants::Ask(const FIntPoint& At) {
	FTile& T = Tiles.FindOrAdd(At);
	if (T.bAsked) return T;
	T.bAsked = true;
	++Coming;
	Async(EAsyncExecution::ThreadPool, [Path = FileOf(Year, At), At, Out = Arrived] {
		FArrived A;
		A.Tile = At;
		TArray64<uint8> Bytes;
		if (IFileManager::Get().FileExists(*Path)) {
			if (FFileHelper::LoadFileToArray(Bytes, *Path)) A.File = FChicagoPlantTile::Read(MoveTemp(Bytes), A.Error);
			else A.Error = TEXT("it cannot be read");
		}
		Out->Enqueue(MoveTemp(A));
	});
	return T;
}

void UChicagoPlants::Look(const FVector2D& Eye) {
	Looked = Eye;
	Wanted.Reset();
	Going.Reset();
	const float Seek = FMath::Max(FarthestM, 60.f) + EarlyM;
	TArray<TPair<double, FKey>> Found;
	for (int32 J = FMath::FloorToInt32((Eye.Y - Seek) / TileM); J <= FMath::FloorToInt32((Eye.Y + Seek) / TileM); ++J)
		for (int32 I = FMath::FloorToInt32((Eye.X - Seek) / TileM); I <= FMath::FloorToInt32((Eye.X + Seek) / TileM); ++I) {
			const TSharedPtr<FChicagoPlantTile> F = Ask({I, J}).File;
			if (!F) continue;
			for (int32 B = 0; B < F->Reach.Num(); ++B) for (int32 Y = 0; Y < F->Side; ++Y) for (int32 X = 0; X < F->Side; ++X) {
				const int32 P = F->PatchOf(B, X, Y);
				if (!F->Patches[P].Plants) continue;
				const double D = Off(Eye, F->East + X * F->CellM, F->North + Y * F->CellM, F->CellM);
				const FKey K{{I, J}, P};
				if (D <= F->Reach[B] + EarlyM && !Here.Contains(K) && !Asked.Contains(K)) Found.Emplace(D, K);
			}
		}
	Found.Sort([](const TPair<double, FKey>& A, const TPair<double, FKey>& B) { return A.Key > B.Key; });
	for (const TPair<double, FKey>& F : Found) Wanted.Add(F.Value);
	for (const auto& H : Here) {
		const FTile* T = Tiles.Find(H.Key.Tile);
		if (Asked.Contains(H.Key)) continue;	// still being stood up
		if (!T || !T->File) { Going.Add(H.Key); continue; }
		const FChicagoPlantTile& F = *T->File;
		const int32 Cells = F.Side * F.Side, Cell = H.Key.Patch % Cells;
		if (Off(Eye, F.East + (Cell % F.Side) * F.CellM, F.North + (Cell / F.Side) * F.CellM, F.CellM) > F.Reach[H.Key.Patch / Cells] + LateM) Going.Add(H.Key);
	}
	// A tile well out of reach gives its file back; it is read again when the visitor returns.
	for (auto It = Tiles.CreateIterator(); It; ++It)
		if ((It.Value().File || It.Value().bMissing) && Off(Eye, It.Key().X * TileM, It.Key().Y * TileM, TileM) > Seek + LateM + TileM) It.RemoveCurrent();
}

void UChicagoPlants::Leave(const FKey& Key) {
	TArray<FStanding> Was;
	if (!Here.RemoveAndCopyValue(Key, Was)) return;
	for (const FStanding& S : Was) {
		if (Meshes[S.Mesh]) Meshes[S.Mesh]->RemoveInstancesById(S.Ids, false);
		Stood -= S.Ids.Num();
	}
}

void UChicagoPlants::Tick(float Delta) {
	Super::Tick(Delta);
	UWorld* World = GetWorld();
	const APlayerController* PC = World ? World->GetFirstPlayerController() : nullptr;
	if (!PC || !PC->PlayerCameraManager || !Arrived) return;
	if (!bSearched) Search(*World);
	if (Year.IsEmpty() || !Meshes.Num()) return;

	const double Began = FPlatformTime::Seconds(), Budget = CVarBudget.GetValueOnGameThread() / 1000.0;
	FArrived A;
	while (Arrived->Dequeue(A)) {
		--Coming;
		FTile& T = Tiles.FindOrAdd(A.Tile);
		T.bAsked = true;
		T.File = A.File;
		T.bMissing = !A.File;
		T.Meshes.Reset();
		if (!A.Error.IsEmpty()) UE_LOG(LogTemp, Error, TEXT("CHICAGO_PLANTS %s: %s"), *FileOf(Year, A.Tile), *A.Error);
		if (!A.File) continue;
		for (float R : A.File->Reach) FarthestM = FMath::Max(FarthestM, R);
		for (const FChicagoPlantTile::FShape& S : A.File->Shapes) {
			const int32* M = MeshOf.Find(S.Id);
			T.Meshes.Add(M ? *M : INDEX_NONE);
			if (!M) UE_LOG(LogTemp, Error, TEXT("CHICAGO_PLANTS %s names the shape %s, which the level does not hold"), *FileOf(Year, A.Tile), *S.Id);
		}
		Looked = FVector2D(1e9, 1e9);
	}

	const FVector Camera = PC->PlayerCameraManager->GetCameraLocation();
	const FVector2D Eye(Camera.X / 100, -Camera.Y / 100);
	if (!CVarShown.GetValueOnGameThread()) {
		Wanted.Reset();
		Here.GetKeys(Going);
		Looked = FVector2D(1e9, 1e9);
	} else if (FVector2D::Distance(Eye, Looked) > LookAgainM) Look(Eye);

	while (Wanted.Num() && Asked.Num() < AtOnce) {
		const FKey K = Wanted.Pop(EAllowShrinking::No);
		const FTile* T = Tiles.Find(K.Tile);
		if (!T || !T->File) continue;
		Asked.Add(K);
		++Coming;
		Async(EAsyncExecution::ThreadPool, [K, File = T->File, Out = Unpacked] {
			TSharedPtr<FUnpacked> U = MakeShared<FUnpacked>();
			U->Key = K;
			U->bWhole = File->Unpack(K.Patch, U->Runs);
			Out->Enqueue(U);
		});
	}
	TSharedPtr<FUnpacked> U;
	while (Unpacked->Dequeue(U)) {
		--Coming;
		if (!U->bWhole) {
			UE_LOG(LogTemp, Error, TEXT("CHICAGO_PLANTS %s: patch %d does not hold what its table says"), *FileOf(Year, U->Key.Tile), U->Key.Patch);
			U->Runs.Empty();
		}
		Ready.Add(U);
	}
	const auto Time = [Began, Budget] { return FPlatformTime::Seconds() - Began < Budget; };
	while (Ready.Num() && Time()) {
		FUnpacked& R = *Ready[0];
		const FTile* T = Tiles.Find(R.Key.Tile);
		TArray<FStanding>& Place = Here.FindOrAdd(R.Key);
		if (T && T->File && R.Next < R.Runs.Num()) {
			const FChicagoPlantRun& Run = R.Runs[R.Next++];
			const int32 M = T->Meshes[Run.Shape];
			if (M != INDEX_NONE && Meshes[M]) {
				FStanding& S = Place.AddDefaulted_GetRef();
				S.Mesh = M;
				S.Ids = Meshes[M]->AddInstancesById(Run.At, true, false);
				Meshes[M]->SetCustomDataById(S.Ids, Run.Tint);
				Stood += S.Ids.Num();
			}
			if (R.Next < R.Runs.Num()) continue;
		}
		Asked.Remove(R.Key);
		Ready.RemoveAt(0);
	}
	while (Going.Num() && Time()) Leave(Going.Pop(EAllowShrinking::No));

	if (IsSettled() != bToldSettled) {
		bToldSettled = !bToldSettled;
		if (bToldSettled) UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLANTS settled at %.1f, %.1f with %d plants in %d patches"), Eye.X, Eye.Y, Stood, Here.Num());
		if (bToldSettled && CheckM > 0) {
			const FString Wrong = Check(Camera, CheckM);
			UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLANTS_CHECK %s within %.0f m of %.1f, %.1f %s"), Wrong.IsEmpty() ? TEXT("PASS") : TEXT("FAIL"), CheckM, Eye.X, Eye.Y, *Wrong);
		}
	}
}

FString UChicagoPlants::Check(const FVector& Eye, float Metres) const {
	TMap<FString, int32> Listed;
	const FVector2D At(Eye.X, Eye.Y);
	const auto In = [&At, Metres](const FVector& P) { return FVector2D::Distance(At, FVector2D(P.X, P.Y)) <= Metres * 100; };
	const double E = Eye.X / 100, N = -Eye.Y / 100;
	for (int32 J = FMath::FloorToInt32((N - Metres) / TileM); J <= FMath::FloorToInt32((N + Metres) / TileM); ++J)
		for (int32 I = FMath::FloorToInt32((E - Metres) / TileM); I <= FMath::FloorToInt32((E + Metres) / TileM); ++I) {
			const FString Path = FileOf(Year, {I, J});
			if (!IFileManager::Get().FileExists(*Path)) continue;
			TArray64<uint8> Bytes;
			FString Error;
			if (!FFileHelper::LoadFileToArray(Bytes, *Path)) return Path + TEXT(" cannot be read");
			const TSharedPtr<FChicagoPlantTile> F = FChicagoPlantTile::Read(MoveTemp(Bytes), Error);
			if (!F) return Path + TEXT(": ") + Error;
			for (int32 P = 0; P < F->Patches.Num(); ++P) {
				if (F->Reach[P / (F->Side * F->Side)] < Metres) continue;	// a band that ends inside the circle is asked with a smaller one
				TArray<FChicagoPlantRun> Runs;
				if (!F->Unpack(P, Runs)) return FString::Printf(TEXT("%s: patch %d is damaged"), *Path, P);
				for (const FChicagoPlantRun& R : Runs) for (const FTransform& T : R.At) if (In(T.GetLocation())) ++Listed.FindOrAdd(F->Shapes[R.Shape].Id);
			}
		}
	if (!Listed.Num()) return TEXT("the files hold no plant here");
	for (const auto& L : Listed) {
		int32 Stands = 0;
		if (const int32* M = MeshOf.Find(L.Key)) for (int32 I = 0; I < Meshes[*M]->GetInstanceCount(); ++I) {
			FTransform T;
			Meshes[*M]->GetInstanceTransform(I, T, true);
			Stands += In(T.GetLocation());
		}
		if (Stands != L.Value) return FString::Printf(TEXT("%s: %d in the files and %d standing"), *L.Key, L.Value, Stands);
	}
	return FString();
}
