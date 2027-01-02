#include "ChicagoLife.h"
#include "Algo/BinarySearch.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/InstancedSkinnedMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"
#include "UnrealClient.h"

namespace {
constexpr uint32 Magic = 0x464C4843;	// "CHLF"
constexpr float BlendS = .25f;	// from standing into walking and back
constexpr float LateShare = 1.1f;	// how much farther than where shadows begin somebody must go to lose theirs again
/** A walker is put somewhere new as soon as they have gone this far across the picture (about a third of a pixel). */
constexpr double ShiftRad = .0003;
constexpr double ShiftCm = 3;	// and never stand farther than this behind where they are, however far off

TAutoConsoleVariable<int32> CVarShown(TEXT("chicago.People"), 1, TEXT("0 takes the people away and keeps them away."));
TAutoConsoleVariable<float> CVarClock(TEXT("chicago.People.Clock"), -1.f, TEXT("Seconds since everybody set off, held still; below 0 the clock runs. For tests and pictures."));
TAutoConsoleVariable<float> CVarShadow(TEXT("chicago.People.ShadowM"), 30.f, TEXT("Metres from the visitor within which people cast shadows."));
TAutoConsoleVariable<float> CVarLevel1(TEXT("chicago.People.Level1M"), 30.f, TEXT("Metres beyond which people are drawn in their second level of detail."));
TAutoConsoleVariable<float> CVarLevel2(TEXT("chicago.People.Level2M"), 60.f, TEXT("Metres beyond which people are drawn in their third level of detail."));
TAutoConsoleVariable<float> CVarGone(TEXT("chicago.People.GoneM"), 600.f, TEXT("Metres beyond which people are not drawn."));

double Mod(double X, double M) { const double R = FMath::Fmod(X, M); return R < 0 ? R + M : R; }
/** What stands after the colon of "name:value", or nothing. */
FString Said(const TArray<FName>& Tags, const TCHAR* Name) {
	for (const FName& Tag : Tags) { FString Left, Right; if (Tag.ToString().Split(TEXT(":"), &Left, &Right) && Left == Name) return Right; }
	return FString();
}
}

/* ---- the packed list ---- */

bool FChicagoPeople::Read(const TArray<uint8>& Bytes, FChicagoPeople& Out, FString& OutError) {
	FMemoryReader In(Bytes);
	uint32 M = 0, Version = 0, Dresses = 0, People = 0, Numbers = 0;
	In << M << Version << Dresses << People << Numbers;
	if (In.IsError() || M != Magic || Version != 1) { OutError = TEXT("not a list of people of version 1"); return false; }
	if (Dresses > 1000 || People > 100000 || Numbers > 64) { OutError = TEXT("its header is damaged"); return false; }
	const auto Name = [&In, &Bytes]() -> FString {
		uint32 Length = 0;
		In << Length;
		if (In.IsError() || Length > 400 || In.Tell() + Length > Bytes.Num()) { In.SetError(); return FString(); }
		const FString S = FString::ConstructFromPtrSize(reinterpret_cast<const UTF8CHAR*>(Bytes.GetData() + In.Tell()), Length);
		In.Seek(In.Tell() + Length);
		return S;
	};
	Out.Numbers = Numbers;
	Out.Dresses.SetNum(Dresses);
	for (FDress& D : Out.Dresses) { D.Name = Name(); In << D.WalkMS; }
	Out.People.SetNum(People);
	for (FChicagoPerson& P : Out.People) {
		P.Id = Name();
		uint8 Dress = 0, Plays = 0, Walks = 0;
		In << Dress << Plays << Walks << P.E << P.N << P.Up << P.Heading << P.Height << P.Start;
		P.Dress = Dress;
		P.Plays = Plays;
		P.bWalks = Walks != 0;
		P.Own.SetNumZeroed(Numbers);
		for (float& V : P.Own) In << V;
		if (P.bWalks) {
			uint32 Points = 0;
			In << P.From.X << P.From.Y << P.To.X << P.To.Y << P.Pace << P.RestTo << P.RestFrom << P.TurnS << P.Right << P.Round << P.StartS << Points;
			if (In.IsError() || Points < 2 || In.Tell() + int64(Points) * 8 > Bytes.Num() || P.Pace <= 0 || P.Round <= 0 || P.TurnS <= 0) { OutError = P.Id + TEXT(" has a damaged way"); return false; }
			P.Ground.SetNum(Points);
			for (FVector2f& G : P.Ground) In << G.X << G.Y;
		}
		if (In.IsError() || Dress >= Dresses || Plays > FChicagoPerson::Walk || P.Height <= 0) { OutError = FString::Printf(TEXT("it ends or is damaged at %s"), *P.Id); return false; }
	}
	if (In.Tell() != Bytes.Num()) { OutError = TEXT("it is longer than its people"); return false; }
	return true;
}

FChicagoPerson::FAt FChicagoPerson::Where(double Clock) const {
	FAt At;
	if (!bWalks) {
		At.E = E; At.N = N; At.Up = Up; At.Heading = Heading;
		return At;
	}
	const FVector2D A(From), B(To), D = B - A;
	const double Long = D.Size(), Go = Long / Pace, Out = FMath::RadiansToDegrees(FMath::Atan2(D.X, D.Y));
	double X = Mod(Clock + StartS, Round), Rest = RestTo;
	const bool bAway = X < Go + RestTo;
	At.Leg = int64(FMath::FloorToDouble((Clock + StartS) / Round)) * 4 + (bAway ? 0 : 2);
	if (!bAway) { X -= Go + RestTo; Rest = RestFrom; }
	const double K = FMath::Min(1.0, X / Go), S = bAway ? K : 1 - K;
	const double U = FMath::Clamp((X - Go - Rest + TurnS) / TurnS, 0.0, 1.0);
	At.E = A.X + D.X * S;
	At.N = A.Y + D.Y * S;
	At.Heading = Out + (bAway ? 0 : 180) + Right * 180 * U * U * (3 - 2 * U);
	At.bMoves = X < Go;
	At.Leg += At.bMoves ? 0 : 1;
	At.Since = At.bMoves ? X : X - Go;
	const float Along = float(S * Long);
	int32 I = Algo::UpperBoundBy(Ground, Along, [](const FVector2f& G) { return G.X; });
	I = FMath::Clamp(I, 1, Ground.Num() - 1);
	At.Up = FMath::GetMappedRangeValueClamped(FVector2f(Ground[I - 1].X, Ground[I].X), FVector2f(Ground[I - 1].Y, Ground[I].Y), Along);
	return At;
}

/* ---- standing them up ---- */

void UChicagoLife::Deinitialize() {
	States.Empty();
	Groups.Empty();
	Kinds.Empty();
	Kept.Empty();
	Home = nullptr;
	Super::Deinitialize();
}

void UChicagoLife::Search(UWorld& World) {
	bSearched = true;
	for (TActorIterator<AActor> It(&World); It; ++It) {
		if (!It->ActorHasTag(TEXT("ChicagoLife"))) continue;
		const FString Year = Said(It->Tags, TEXT("year")), Path = FPaths::ProjectContentDir() / TEXT("ChicagoData/Life") / Year / TEXT("people.bin");
		TArray<uint8> Bytes;
		FString Error;
		FChicagoPeople Read;
		if (!FFileHelper::LoadFileToArray(Bytes, *Path)) Error = TEXT("it cannot be read");
		else FChicagoPeople::Read(Bytes, Read, Error);
		TMap<FString, FKind> Found;
		TInlineComponentArray<UInstancedSkinnedMeshComponent*> Named(*It);
		for (UInstancedSkinnedMeshComponent* C : Named) {
			FKind K;
			K.Mesh = Cast<USkeletalMesh>(C->GetSkinnedAsset());
			K.Movements = Cast<UAnimSequenceTransformProviderData>(C->GetTransformProvider());
			if (K.Mesh && K.Movements) Found.Add(Said(C->ComponentTags, TEXT("dress")), K);
			C->SetVisibility(false);	// it only names what it holds
		}
		for (const FChicagoPeople::FDress& D : Read.Dresses) {
			const FKind* K = Found.Find(D.Name);
			if (!K) { Error = FString::Printf(TEXT("it names the dress %s, which the level does not hold"), *D.Name); break; }
			Kinds.Add(*K);
			Kept.Add(K->Mesh);
			Kept.Add(K->Movements);
		}
		if (!Error.IsEmpty()) {
			UE_LOG(LogTemp, Error, TEXT("CHICAGO_LIFE %s: %s"), *Path, *Error);
			Kinds.Reset();
			return;
		}
		Here = MoveTemp(Read);
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE year=%s people=%d dresses=%d"), *Year, Here.People.Num(), Here.Dresses.Num());
		return;
	}
}

void UChicagoLife::StandUp() {
	UWorld* World = GetWorld();
	FActorSpawnParameters How;
	How.ObjectFlags |= RF_Transient;
	Home = World->SpawnActor<AActor>(How);
	USceneComponent* Root = NewObject<USceneComponent>(Home);
	Home->SetRootComponent(Root);
	Root->RegisterComponent();
	FBox All(ForceInit);
	for (const FChicagoPerson& P : Here.People) {
		All += FVector(P.E, -P.N, P.Up) * 100;
		if (P.bWalks) for (const FVector2f& X : {P.From, P.To}) for (const FVector2f& G : {P.Ground[0], P.Ground.Last()}) All += FVector(X.X, -X.Y, G.Y) * 100;
	}
	Groups.SetNum(Kinds.Num() * 2);
	for (int32 I = 0; I < Groups.Num(); ++I) {
		const FKind& K = Kinds[I / 2];
		FGroup& G = Groups[I];
		// The order matters: the movements are bound to the mesh the component holds, and both before it is drawn.
		G.Draws = NewObject<UInstancedSkinnedMeshComponent>(Home);
		G.Draws->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		G.Draws->SetCanEverAffectNavigation(false);
		G.Draws->SetSkinnedAssetAndUpdate(K.Mesh);
		G.Draws->SetCastShadow(I % 2 == 1);
		G.Draws->SetNumCustomDataFloats(Here.Numbers);
		G.Draws->SetHasPerInstancePrevTransforms(true);
		G.Draws->SetPrimitiveBoundsOverride(All.ExpandBy(400));	// the same whoever is where: nobody's step makes the engine measure it anew
		G.Plays = UAnimSequenceTransformProviderDataInstance::CreateAnimSequenceTransformProviderDataInstance(K.Movements, G.Draws);
		G.Draws->SetTransformProvider(G.Plays);
		G.Draws->SetupAttachment(Root);
		Kept.Add(G.Plays);
	}
	SetGone();
	States.SetNum(Here.People.Num());
	bUp = true;
}

void UChicagoLife::TakeAway() {
	if (Home) Home->Destroy();
	Home = nullptr;
	for (const FGroup& G : Groups) Kept.Remove(G.Plays);
	Groups.Reset();
	States.Reset();
	LevelsWas = FVector4f(0, 0, 0, 0);
	bUp = false;
}

void UChicagoLife::SetGone() {
	// Nought would mean no limit to the engine, which does nothing when the distance is the one it has.
	const int32 Gone = FMath::Max(1, FMath::RoundToInt(CVarGone.GetValueOnGameThread() * 100));
	for (const FGroup& G : Groups) G.Draws->SetCullDistances(0, Gone);
}

void UChicagoLife::SetLevels(float Fov, float Aspect) {
	// The engine changes to the next level at a size on the screen, which it measures with the diagonal of the mesh's box.
	// Worked out from metres and the view, a level stands for the same metres in any view.
	const FVector4f Is(Fov, Aspect, CVarLevel1.GetValueOnGameThread(), CVarLevel2.GetValueOnGameThread());
	if (Is.Equals(LevelsWas, .01f)) return;
	LevelsWas = Is;
	const float Wide = Aspect / FMath::Tan(FMath::DegreesToRadians(Fov / 2));
	for (const FKind& K : Kinds)
		for (int32 L = 1; L < K.Mesh->GetLODNum(); ++L)
			K.Mesh->GetLODInfo(L)->ScreenSize = FPerPlatformFloat(Wide * float(K.Mesh->GetBounds().BoxExtent.Length() / 100) / FMath::Max(1.f, L == 1 ? Is.Z : Is.W));
	for (const FGroup& G : Groups) if (G.Draws->IsRegistered()) G.Draws->MarkRenderStateDirty();
}

/* ---- what they do ---- */

UChicagoLife::FPlay UChicagoLife::PlayOf(const FChicagoPerson& P, const FChicagoPerson::FAt& At) const {
	const UAnimSequenceTransformProviderData* M = Kinds[P.Dress].Movements;
	FPlay Is;
	if (At.bMoves) {
		// The walk was recorded at the dress's own size: a taller person's legs cover more ground, so they go slower.
		Is.Sequence = FChicagoPerson::Walk;
		Is.Rate = P.Pace / (Here.Dresses[P.Dress].WalkMS * P.Height);
		Is.Position = At.Since * Is.Rate;
	} else {
		Is.Sequence = P.bWalks ? int32(FChicagoPerson::Stand) : P.Plays;
		Is.Position = P.Start * M->GetSequencePlayLength(Is.Sequence) + Now;
	}
	Is.Position = Mod(Is.Position, M->GetSequencePlayLength(Is.Sequence));
	return Is;
}

void UChicagoLife::Play(const FChicagoPerson& P, FState& S, const FChicagoPerson::FAt& At, float Blend) {
	const FPlay Is = PlayOf(P, At);
	FGroup& G = Groups[S.Group];
	bool bTaken;
	if (FixedWas >= 0) {
		FAnimSequenceTrackManualData D;
		D.SequenceIndex = Is.Sequence;
		D.Position = float(Is.Position);
		bTaken = G.Plays->SetManualData(S.Track, 0, D);
	} else {
		FAnimSequenceTrackAutoPlayData D;
		D.SequenceIndex = Is.Sequence;
		D.Position = float(Is.Position);
		D.PlayRate = float(Is.Rate);
		D.BlendTime = Blend;
		bTaken = G.Plays->SetAutoPlayData(S.Track, 0, D);
	}
	if (!bTaken) UE_LOG(LogTemp, Error, TEXT("CHICAGO_LIFE %s: their movement was refused"), *P.Id);
	S.Leg = At.Leg;
	S.bMoves = At.bMoves;
	G.bMoved = true;
}

void UChicagoLife::Enter(int32 Person, bool bNear, const FChicagoPerson::FAt& At) {
	const FChicagoPerson& P = Here.People[Person];
	FState& S = States[Person];
	S.Group = P.Dress * 2 + bNear;
	FGroup& G = Groups[S.Group];
	S.Track = G.Free.Num() ? G.Free.Pop() : G.Plays->AllocateTrack();
	Play(P, S, At, 0);
	S.Last = FChicagoPerson::Place(At, P.Height);
	S.Moved = Now;
	S.bGoing = false;
	S.Copy = G.Draws->AddInstance(S.Last, S.Track, true);
	G.Draws->SetCustomData(S.Copy, P.Own);
	G.bMoved = true;
}

void UChicagoLife::Leave(FState& S) {
	FGroup& G = Groups[S.Group];
	G.Draws->RemoveInstance(S.Copy);
	G.Free.Add(S.Track);
	G.bMoved = true;
	S.Group = S.Track = INDEX_NONE;
}

void UChicagoLife::Update(const FVector& Eye, bool bAll, float Delta) {
	const double Shade = CVarShadow.GetValueOnGameThread() * 100;
	for (int32 I = 0; I < Here.People.Num(); ++I) {
		const FChicagoPerson& P = Here.People[I];
		FState& S = States[I];
		const bool bNew = S.Group == INDEX_NONE;
		const double Off = bNew ? 0 : FVector::Dist(Eye, S.Last.GetLocation());
		const bool bDue = bNew || bAll || P.bWalks && (!S.bMoves || (Now - S.Moved) * P.Pace * 100 >= FMath::Min(Off * ShiftRad, ShiftCm));	// who rests may be turning
		if (!bNew && !bDue && (Off < Shade) == (S.Group % 2 == 1)) continue;
		const FChicagoPerson::FAt At = P.Where(Now);
		const FTransform To = FChicagoPerson::Place(At, P.Height);
		const double Far = FVector::Dist(Eye, To.GetLocation());
		const bool bWasNear = !bNew && S.Group % 2 == 1, bNear = Far < (bWasNear ? Shade * LateShare : Shade);
		if (bNew || bNear != bWasNear) {
			if (!bNew) Leave(S);
			Enter(I, bNear, At);
			continue;
		}
		if (bAll || At.Leg != S.Leg) Play(P, S, At, bAll ? 0.f : BlendS);
		if (!bAll && !P.bWalks) continue;
		// Where they were one picture ago, for the blur: they may not have been moved in every one.
		const double Ago = Now - S.Moved;
		const FTransform Was = bAll || Ago <= 0 ? To : Ago <= Delta * 1.01 ? S.Last : FTransform(To.GetRotation(), FMath::Lerp(To.GetLocation(), S.Last.GetLocation(), Delta / Ago), To.GetScale3D());
		// Who has just stopped is sent once more: the engine keeps the place before until it is told another, and would smear them all through their rest.
		const bool bGoes = !To.Equals(Was, .001);
		if (bAll || bGoes || S.bGoing || !To.Equals(S.Last, .001)) {
			Groups[S.Group].Draws->SetInstanceTransforms(S.Copy, To, Was, true);
			Groups[S.Group].bMoved = true;
			S.bGoing = bGoes;
		}
		S.Last = To;
		S.Moved = Now;
	}
	for (FGroup& G : Groups) {
		if (!G.Draws->IsRegistered()) G.Draws->RegisterComponent();
		else if (G.bMoved) G.Draws->MarkRenderInstancesDirty();
		G.bMoved = false;
	}
}

void UChicagoLife::Tick(float Delta) {
	Super::Tick(Delta);
	UWorld* World = GetWorld();
	const APlayerController* PC = World ? World->GetFirstPlayerController() : nullptr;
	if (!PC || !PC->PlayerCameraManager) return;
	if (!bSearched) Search(*World);
	if (!Here.People.Num()) return;
	if (!CVarShown.GetValueOnGameThread()) {
		if (bUp) TakeAway();
		Cost = 0;
		return;
	}
	const double Began = FPlatformTime::Seconds();
	const float Fixed = CVarClock.GetValueOnGameThread();
	const bool bAll = !bUp || (Fixed >= 0 ? Fixed != FixedWas : FixedWas >= 0);	// the clock was put somewhere, or let go
	FixedWas = Fixed;
	Now = Fixed >= 0 ? double(Fixed) : World->GetTimeSeconds();
	if (!bUp) StandUp();
	FVector2D Screen(16, 9);
	if (const UGameViewportClient* V = World->GetGameViewport()) V->GetViewportSize(Screen);
	SetLevels(PC->PlayerCameraManager->GetFOVAngle(), Screen.Y > 0 ? float(Screen.X / Screen.Y) : 16.f / 9);
	SetGone();
	Update(PC->PlayerCameraManager->GetCameraLocation(), bAll, Delta);
	Cost = (FPlatformTime::Seconds() - Began) * 1000;
}

/* ---- for the tests ---- */

int32 UChicagoLife::Copies() const {
	int32 N = 0;
	for (const FGroup& G : Groups) N += G.Draws->GetInstanceCount();
	return N;
}

bool UChicagoLife::Shown(int32 Person, FShown& Out) const {
	if (!bUp || !States.IsValidIndex(Person) || States[Person].Group == INDEX_NONE) return false;
	const FState& S = States[Person];
	const UInstancedSkinnedMeshComponent* C = Groups[S.Group].Draws;
	const UAnimSequenceTransformProviderDataInstance* Plays = Groups[S.Group].Plays;
	int32 Track = INDEX_NONE;
	if (!C->GetInstanceTransform(S.Copy, Out.At, true) || !C->GetInstancePrevTransform(S.Copy, Out.Was, true) || !C->GetInstanceAnimationIndex(S.Copy, Track) || Track != S.Track) return false;
	Out.Sequence = Plays->GetSequenceIndex(S.Track, 0);
	Out.Position = Plays->GetPosition(S.Track, 0).TargetPosition;
	Out.bNear = S.Group % 2 == 1;
	Out.Own.SetNumZeroed(Here.Numbers);
	return C->GetCustomData(S.Copy, Out.Own);
}
