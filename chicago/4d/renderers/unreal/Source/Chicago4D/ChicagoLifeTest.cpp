#include "ChicagoLifeTest.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "ChicagoLife.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Rendering/SkeletalMeshRenderData.h"
#include "UnrealClient.h"

namespace {
double Mod360(double D) { D = FMath::Fmod(D, 360.0); return D < 0 ? D + 360 : D; }
void Set(const TCHAR* Name, float V) { if (IConsoleVariable* C = IConsoleManager::Get().FindConsoleVariable(Name)) C->Set(V, ECVF_SetByConsole); }
TArray<FString> Split(const TCHAR* Key, const TCHAR* By) {
	FString S;
	TArray<FString> Out;
	FParse::Value(FCommandLine::Get(), Key, S, false);
	S.ParseIntoArray(Out, By);
	return Out;
}
/** Of the shoe and the ankle: what may not slide. */
const TCHAR* const Feet[] = {TEXT("foot_l"), TEXT("ball_l"), TEXT("foot_r"), TEXT("ball_r")};
}

bool UChicagoLifeTest::ShouldCreateSubsystem(UObject* Outer) const {
	return Super::ShouldCreateSubsystem(Outer) && FCString::Stristr(FCommandLine::Get(), TEXT("-ChicagoLife"));
}

void UChicagoLifeTest::OnWorldBeginPlay(UWorld& World) {
	Super::OnWorldBeginPlay(World);
	for (const FString& S : Split(TEXT("ChicagoLifeClocks="), TEXT(","))) Clocks.Add(FCString::Atof(*S));
	const TArray<FString> F = Split(TEXT("ChicagoLifeFly="), TEXT(","));
	for (int32 I = 0; I + 1 < F.Num(); I += 2) Fly.Emplace(FCString::Atof(*F[I]), FCString::Atof(*F[I + 1]));
	for (const FString& S : Split(TEXT("ChicagoLifeViews="), TEXT(";"))) {
		TArray<FString> V;
		S.ParseIntoArray(V, TEXT(","));
		if (V.Num() != 8) { UE_LOG(LogTemp, Error, TEXT("CHICAGO_LIFE_TEST this is no view: %s"), *S); continue; }
		const auto N = [&V](int32 I) { return FCString::Atof(*V[I]); };
		Views.Add({V[0], FVector(N(1), -N(2), N(3)) * 100, FRotator(N(5), N(4) - 90, 0), N(6), N(7)});
	}
	FParse::Value(FCommandLine::Get(), TEXT("ChicagoLifeShots="), Shots, false);
	FParse::Value(FCommandLine::Get(), TEXT("ChicagoLifeHold="), Hold);
}

void UChicagoLifeTest::Look(const FVector& At, const FRotator& Turn, float Wide) {
	if (!Camera) {
		Camera = GetWorld()->SpawnActor<ACameraActor>();
		Camera->GetCameraComponent()->SetConstraintAspectRatio(false);
	}
	Camera->SetActorLocationAndRotation(At, Turn);
	Camera->GetCameraComponent()->SetFieldOfView(Wide);
	if (APlayerController* PC = GetWorld()->GetFirstPlayerController()) {
		if (PC->GetViewTarget() != Camera) PC->SetViewTarget(Camera);
		if (PC->GetHUD()) PC->GetHUD()->bShowHUD = false;	// a picture of the street, not of the help
	}
}

void UChicagoLifeTest::Tell(const UChicagoLife& Life, const TCHAR* How) const {
	const TArray<FChicagoPerson>& People = Life.List().People;
	const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	const FVector Eye = PC && PC->PlayerCameraManager ? PC->PlayerCameraManager->GetCameraLocation() : FVector::ZeroVector;
	for (int32 I = 0; I < People.Num(); ++I) {
		UChicagoLife::FShown S;
		if (!Life.Shown(I, S)) { UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_MISSING clock=%.4f id=%s"), Life.Clock(), *People[I].Id); continue; }
		// The top of what is solid under them, for those who stand on something that is.
		FHitResult Hit;
		const FVector At = S.At.GetLocation();
		const bool bHit = GetWorld()->LineTraceSingleByObjectType(Hit, At + FVector(0, 0, 60), At - FVector(0, 0, 60), FCollisionObjectQueryParams(ECC_WorldStatic));
		FString Own;
		for (float V : S.Own) Own += FString::Printf(TEXT("%.4f,"), V);
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_AT how=%s clock=%.4f id=%s dress=%s e=%.4f n=%.4f up=%.4f heading=%.3f height=%.4f plays=%d position=%.4f near=%d level=%d off=%.3f ground=%s own=%s"), How, Life.Clock(), *People[I].Id,
			*Life.List().Dresses[People[I].Dress].Name, At.X / 100, -At.Y / 100, At.Z / 100, Mod360(S.At.Rotator().Yaw + 180), S.At.GetScale3D().Z, S.Sequence, S.Position, S.bNear, S.Level, FVector::Dist(Eye, At) / 100,
			bHit ? *FString::Printf(TEXT("%.4f"), Hit.ImpactPoint.Z / 100) : TEXT("none"), *Own);
	}
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_COUNT how=%s clock=%.4f people=%d copies=%d"), How, Life.Clock(), People.Num(), Life.Copies());
}

void UChicagoLifeTest::TellDresses(const UChicagoLife& Life) const {
	for (int32 D = 0; D < Life.List().Dresses.Num(); ++D) {
		const FString& Name = Life.List().Dresses[D].Name;
		USkeletalMesh* Mesh = Life.Mesh(D);
		// Whose garment each corner is, as it arrived: the second picture coordinate in every level.
		const FSkeletalMeshRenderData* Data = Mesh->GetResourceForRendering();
		for (int32 L = 0; L < Data->LODRenderData.Num(); ++L) {
			const FStaticMeshVertexBuffer& B = Data->LODRenderData[L].StaticVertexBuffers.StaticMeshVertexBuffer;
			TMap<int32, int32> Count;
			const bool bRead = B.GetNumTexCoords() > 1 && B.GetTexCoordData();
			if (bRead) for (uint32 V = 0; V < B.GetNumVertices(); ++V) ++Count.FindOrAdd(FMath::RoundToInt(B.GetVertexUV(V, 1).X * 16 - .5f));
			Count.KeySort(TLess<int32>());
			FString S;
			for (const auto& C : Count) S += FString::Printf(TEXT("%d:%d,"), C.Key, C.Value);
			UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_LEVEL dress=%s level=%d coordinates=%d read=%d corners=%d garments=%s"), *Name, L, B.GetNumTexCoords(), bRead, B.GetNumVertices(), S.IsEmpty() ? TEXT("-") : *S);
		}
		// The feet through one walk, from the movement as it was packaged, in the dress's own axes, centimetres.
		const UAnimSequence* Walk = Life.Movements(D)->GetSequences()[FChicagoPerson::Walk].Sequence;
		const FReferenceSkeleton& Mine = Walk->GetSkeleton()->GetReferenceSkeleton();
		constexpr int32 Samples = 120;
		for (const TCHAR* Bone : Feet) {
			if (Mine.FindBoneIndex(Bone) == INDEX_NONE) { UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_NO_BONE dress=%s bone=%s"), *Name, Bone); continue; }
			FString S;
			for (int32 K = 0; K < Samples; ++K) {
				FTransform At = FTransform::Identity;
				for (int32 B = Mine.FindBoneIndex(Bone); B != INDEX_NONE; B = Mine.GetParentIndex(B)) {
					FTransform Own;
					Walk->GetBoneTransform(Own, FSkeletonPoseBoneIndex(B), FAnimExtractContext(double(Walk->GetPlayLength()) * K / Samples), false);
					At = At * Own;
				}
				const FVector L = At.GetLocation();
				const FQuat Q = At.GetRotation();
				S += FString::Printf(TEXT("%.4f/%.4f/%.4f/%.6f/%.6f/%.6f/%.6f,"), L.X, L.Y, L.Z, Q.X, Q.Y, Q.Z, Q.W);
			}
			UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_FOOT dress=%s bone=%s seconds=%.5f at=%s"), *Name, Bone, Walk->GetPlayLength(), *S);
		}
	}
}

void UChicagoLifeTest::Finish() {
	Phase = Done;
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_TEST_DONE"));
	UKismetSystemLibrary::QuitGame(this, GetWorld()->GetFirstPlayerController(), EQuitPreference::Quit, false);
}

void UChicagoLifeTest::Tick(float Delta) {
	Super::Tick(Delta);
	const UChicagoLife* Life = GetWorld()->GetSubsystem<UChicagoLife>();
	if (Phase == Done || !Life || !GetWorld()->GetFirstPlayerController()) return;
	Waited += Delta;
	++Frames;
	const auto Next = [this](auto P) { Phase = P; Step = Frames = 0; Waited = 0; };
	const TArray<FChicagoPerson>& People = Life->List().People;
	if (Phase == Settling) {
		if (Waited < Settle) return;
		if (!Life->IsUp()) { UE_LOG(LogTemp, Error, TEXT("CHICAGO_LIFE_TEST nobody stands in this level")); Finish(); return; }
		if (Clocks.Num()) { TellDresses(*Life); Next(AtClocks); } else Next(Shooting);
	} else if (Phase == AtClocks) {
		// The test's Tick and the people's run in no set order: two frames after the clock is set they have surely moved.
		if (Frames == 1) Set(TEXT("chicago.People.Clock"), Clocks[Step]);
		if (Frames < 4) return;
		Tell(*Life, TEXT("held"));
		Frames = 0;
		if (++Step == Clocks.Num()) { Set(TEXT("chicago.People.Clock"), -1); Next(Flying); }
	} else if (Phase == Flying) {
		if (Frames < 4) return;
		if (Frames == 4) Tell(*Life, TEXT("running"));
		const double Gone = Waited * 20;	// metres
		double Left = Gone;
		int32 I = 0;
		while (I + 1 < Fly.Num() && Left > FVector2D::Distance(Fly[I], Fly[I + 1])) { Left -= FVector2D::Distance(Fly[I], Fly[I + 1]); ++I; }
		if (I + 1 >= Fly.Num()) {
			Tell(*Life, TEXT("running"));
			UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_FLOWN frames=%d metres=%.0f wrong=%d worst_cm=%.3f changes=%d rests=%d smeared=%d game_ms=%.4f game_most_ms=%.4f"), Flown, Gone, Wrong, WorstCm, Changes, Rests, Smeared, CostSum / FMath::Max(1, Flown), CostMost);
			Set(TEXT("chicago.People"), 0);
			Next(Away);
			return;
		}
		const FVector2D At = Fly[I] + (Fly[I + 1] - Fly[I]).GetSafeNormal() * Left;
		Look(FVector(At.X, -At.Y, 4) * 100, FRotator(-5, 0, 0), 90);
		++Flown;
		CostSum += Life->CostMs();
		CostMost = FMath::Max(CostMost, Life->CostMs());
		Wrong += Life->Copies() != People.Num();
		WasNear.SetNumZeroed(People.Num());
		WasAt.SetNum(People.Num());
		for (int32 P = 0; P < People.Num(); ++P) {
			UChicagoLife::FShown S;
			if (!Life->Shown(P, S)) { ++Wrong; continue; }
			Changes += WasNear[P] != S.bNear;
			WasNear[P] = S.bNear;
			// Somebody who is where they were in the picture before must not be drawn as if they came from elsewhere. Far walkers wait some pictures between two steps: these do move.
			if (People[P].bWalks && !People[P].Where(Life->Clock()).bMoves && S.At.Equals(WasAt[P], .001)) {
				++Rests;
				Smeared += !S.Was.Equals(S.At, .01);
			}
			WasAt[P] = S.At;
			WorstCm = FMath::Max(WorstCm, FVector::Dist(S.At.GetLocation(), FChicagoPerson::Place(People[P].Where(Life->Clock()), People[P].Height).GetLocation()));
		}
	} else if (Phase == Away) {
		if (Frames < 5) return;
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_LIFE_OFF up=%d copies=%d"), Life->IsUp(), Life->Copies());
		Set(TEXT("chicago.People"), 1);
		Next(Back);
	} else if (Phase == Back) {
		if (Frames < 5) return;
		Tell(*Life, TEXT("again"));
		if (Views.Num()) Next(Shooting); else Finish();
	} else if (Phase == Shooting) {
		if (Step == Views.Num()) { if (Waited > 1) Finish(); return; }
		const FView& V = Views[Step];
		if (Frames == 3) {	// the picture asked for last is drawn by now
			Set(TEXT("chicago.People.Clock"), V.Clock);
			Look(V.At, V.Turn, V.Wide);
		}
		if (Waited < Hold) return;
		FScreenshotRequest::RequestScreenshot(Shots / V.Name + TEXT(".png"), false, false);
		++Step;
		Frames = 0;
		Waited = 0;
	}
}
