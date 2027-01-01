#include "ChicagoPeopleTest.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InstancedSkinnedMeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "DynamicRHI.h"
#include "Engine/GameViewportClient.h"
#include "Engine/SkeletalMesh.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "RenderTimer.h"
#include "UnrealClient.h"

namespace {
constexpr float ShadowM = 30.f, PaceM = 1.2f;
/** People within so many metres of the busiest point of the walk on Lake Street in 1835, at 12:30. */
constexpr struct { float Metres; int32 People; } Street[] = {{12, 6}, {30, 24}, {60, 44}, {110, 93}, {250, 255}};
/** Rows at three distances, and the share of the people in each. */
constexpr struct { float Metres, Share; } Rows[] = {{20, .2f}, {60, .3f}, {110, .5f}};

float At(TArray<float>& Sorted, double Q) {
	return Sorted.IsEmpty() ? 0.f : Sorted[FMath::Clamp(FMath::CeilToInt(Q * Sorted.Num()) - 1, 0, Sorted.Num() - 1)];
}
}

AChicagoPeopleTest::AChicagoPeopleTest() {
	PrimaryActorTick.bCanEverTick = true;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
}

void AChicagoPeopleTest::BeginPlay() {
	Super::BeginPlay();
	FString Text = TEXT("i100"), View = TEXT("90,0,0,1.65,0,0"), Far = TEXT("30,60");
	const TCHAR* Line = FCommandLine::Get();
	FParse::Value(Line, TEXT("PeopleRuns="), Text, false);
	FParse::Value(Line, TEXT("PeopleView="), View, false);
	FParse::Value(Line, TEXT("PeopleLevels="), Far, false);
	FParse::Value(Line, TEXT("PeopleSettle="), Settle);
	FParse::Value(Line, TEXT("PeopleMeasure="), Measure);
	FParse::Value(Line, TEXT("PeopleShots="), Shots);
	TArray<FString> Said, V, L;
	Text.ParseIntoArray(Said, TEXT(","));
	View.ParseIntoArray(V, TEXT(","));
	Far.ParseIntoArray(L, TEXT(","));
	for (const FString& M : L) Levels.Add(FCString::Atof(*M));
	for (const FString& S : Said) {
		FRun R;
		R.Said = S;
		R.How = S[0];
		R.Count = FCString::Atoi(*S.RightChop(1));
		R.bFarShadows = S.EndsWith(TEXT("s")) || S.EndsWith(TEXT("sm"));
		R.bWalk = S.EndsWith(TEXT("m"));
		Runs.Add(R);
	}
	Fov = FCString::Atof(*V[0]);
	Camera = GetWorld()->SpawnActor<ACameraActor>(FVector(FCString::Atof(*V[1]), FCString::Atof(*V[2]), FCString::Atof(*V[3])) * 100, FRotator(FCString::Atof(*V[5]), FCString::Atof(*V[4]), 0));
	Camera->GetCameraComponent()->SetConstraintAspectRatio(false);
	Camera->GetCameraComponent()->SetFieldOfView(Fov);
	for (const FChicagoPersonKind& K : Kinds) {
		TArray<FString> Plays;
		for (const auto& Q : K.Movements->GetSequences()) Plays.Add(FString::Printf(TEXT("%s %.2fs"), *GetNameSafe(Q.Sequence), Q.Sequence ? Q.Sequence->GetPlayLength() : 0.f));
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_PEOPLE_KIND %s levels=%d surfaces=%d plays=%s"), *K.Mesh->GetName(), K.Mesh->GetLODNum(), K.Mesh->GetMaterials().Num(), *FString::Join(Plays, TEXT("; ")));
	}
}

void AChicagoPeopleTest::Lay(const FRun& Run) {
	FRandomStream Deal(1835);
	People.Reset();
	const auto Add = [this, &Deal](double X, double Y, float Yaw) {
		FPerson& P = People.AddDefaulted_GetRef();
		P.At = FVector(X, Y, 0) * 100;
		P.Yaw = Yaw;
		P.Kind = (People.Num() - 1) % Kinds.Num();
	};
	if (Run.How == 'p') {	// the older figures of this line are placed by people_test.py
		for (int32 I = 0; I < Run.Count; ++I) Add(-30, 1.0 + I, 90);
	} else if (Run.How == 'w' || Run.How == 'v') {
		float From = 2;
		for (const auto& Ring : Street) {
			while (People.Num() < FMath::Min(Run.Count, Ring.People)) {
				const double D = FMath::Sqrt(FMath::Lerp(From * From, Ring.Metres * Ring.Metres, Deal.FRand())), A = FMath::DegreesToRadians(Deal.FRandRange(-42.f, 42.f));
				Add(D * FMath::Cos(A), D * FMath::Sin(A), Deal.FRandRange(0.f, 360.f));
			}
			From = Ring.Metres;
		}
	} else if (Run.Count == 1) {
		Add(Rows[0].Metres, 0, 90);
	} else for (const auto& Row : Rows) {
		const int32 Here = FMath::RoundToInt(Run.Count * Row.Share), Wide = FMath::Max(1, FMath::FloorToInt(Row.Metres * 1.8f / 1.2f));
		for (int32 I = 0; I < Here; ++I) {
			const int32 InRow = FMath::Min(Wide, Here - I / Wide * Wide);
			const double Step = FMath::Max(1.2, Row.Metres * 1.8 / InRow);
			Add(Row.Metres + I / Wide * 1.5, (I % Wide - (InRow - 1) * .5) * Step + (I / Wide % 2) * .6, 90 + Deal.FRandRange(-60.f, 60.f));
		}
	}
	for (int32 I = 0; I < People.Num(); ++I) People[I].bWalks = Run.bWalk && I % 2;
}

void AChicagoPeopleTest::Clear() {
	for (UInstancedSkinnedMeshComponent* G : Groups) G->DestroyComponent();
	for (USkeletalMeshComponent* S : Singles) S->DestroyComponent();
	Groups.Reset();
	Singles.Reset();
	People.Reset();
}

void AChicagoPeopleTest::Stand(const FRun& Run) {
	Clear();
	for (TActorIterator<AActor> It(GetWorld()); It; ++It) if (It->ActorHasTag(TEXT("OlderFigure"))) It->SetActorHiddenInGame(Run.How != 'p');
	Lay(Run);
	const bool bSingly = Run.How == 'k' || Run.How == 'v';
	// The size at which the engine changes to the next level, from the metres it should happen at. It measures with the
	// diagonal of the mesh's box (GetGpuLodInstanceRadius), so a level stands for the same metres in any view.
	const FVector2D Screen = GEngine->GameViewport->Viewport->GetSizeXY();
	const float Lens = Screen.X / Screen.Y / FMath::Tan(FMath::DegreesToRadians(Fov / 2));
	for (const FChicagoPersonKind& K : Kinds)
		for (int32 L = 1; L < K.Mesh->GetLODNum() && Levels.IsValidIndex(L - 1); ++L)
			K.Mesh->GetLODInfo(L)->ScreenSize = FPerPlatformFloat(Lens * float(K.Mesh->GetBounds().BoxExtent.Length() / 100) / Levels[L - 1]);

	FRandomStream Deal(4);
	if (bSingly) {
		for (FPerson& P : People) {
			USkeletalMeshComponent* S = NewObject<USkeletalMeshComponent>(this);
			S->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			S->SetSkeletalMeshAsset(Kinds[P.Kind].Mesh);
			S->SetCastShadow(Run.bFarShadows || P.At.Size2D() < ShadowM * 100);
			S->SetWorldLocationAndRotation(P.At, FRotator(0, P.Yaw, 0));
			S->RegisterComponent();
			UAnimSequence* Plays = Kinds[P.Kind].Movements->GetSequences()[Singles.Num() / Kinds.Num() % 2].Sequence;
			S->PlayAnimation(Plays, true);
			S->SetPosition(Deal.FRand() * Plays->GetPlayLength(), false);
			S->SetPlayRate(Deal.FRandRange(.8f, 1.2f));
			P.Group = Singles.Add(S);
		}
		return;
	}
	TMap<int32, int32> Made;	// one component for a dress near, where everybody casts a shadow, and one for it far off
	TArray<UAnimSequenceTransformProviderDataInstance*> Tracks;
	for (int32 I = 0; I < People.Num(); ++I) {
		FPerson& P = People[I];
		const bool bNear = P.At.Size2D() < ShadowM * 100;
		const int32 Key = P.Kind * 2 + bNear;
		if (!Made.Contains(Key)) {
			UInstancedSkinnedMeshComponent* G = NewObject<UInstancedSkinnedMeshComponent>(this);
			G->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			G->SetSkinnedAssetAndUpdate(Kinds[P.Kind].Mesh);
			G->SetCastShadow(bNear || Run.bFarShadows);
			G->SetHasPerInstancePrevTransforms(Run.bWalk);
			Tracks.Add(UAnimSequenceTransformProviderDataInstance::CreateAnimSequenceTransformProviderDataInstance(Kinds[P.Kind].Movements, G));
			G->SetTransformProvider(Tracks.Last());
			G->SetupAttachment(GetRootComponent());
			Made.Add(Key, Groups.Add(G));
		}
		P.Group = Made[Key];
		// A track for each person: their own movement, start and pace. The copy's animation index is its track.
		FAnimSequenceTrackAutoPlayData Plays;
		Plays.SequenceIndex = I / Kinds.Num() % 2;
		Plays.Position = Deal.FRand() * Kinds[P.Kind].Movements->GetSequencePlayLength(Plays.SequenceIndex);
		Plays.PlayRate = Deal.FRandRange(.8f, 1.2f);
		const int32 Track = Tracks[P.Group]->AllocateTrack();
		if (!Tracks[P.Group]->SetAutoPlayData(Track, 0, Plays)) UE_LOG(LogTemp, Error, TEXT("CHICAGO_PEOPLE a track was refused"));
		P.Id = Groups[P.Group]->AddInstance(FTransform(FRotator(0, P.Yaw, 0), P.At), Track, true);
	}
	for (UInstancedSkinnedMeshComponent* G : Groups) G->RegisterComponent();
}

void AChicagoPeopleTest::Walk() {
	// To and fro over four metres: what moving people to new places every frame costs, not how a person walks.
	const double Gone = FMath::Abs(FMath::Fmod(GetWorld()->GetTimeSeconds() * PaceM, 8.0) - 4.0) * 100;
	for (const FPerson& P : People) {
		if (!P.bWalks) continue;
		const FTransform To(FRotator(0, P.Yaw, 0), P.At + FRotator(0, P.Yaw + 90, 0).Vector() * Gone);
		if (Singles.Num()) { Singles[P.Group]->SetWorldTransform(To); continue; }
		FTransform Was;
		Groups[P.Group]->GetInstanceTransform(P.Id, Was, true);
		Groups[P.Group]->SetInstanceTransforms(P.Id, To, Was, true);
	}
}

void AChicagoPeopleTest::Tick(float Delta) {
	Super::Tick(Delta);
	APlayerController* PC = GetWorld()->GetFirstPlayerController();
	if (!PC) return;
	if (PC->GetViewTarget() != Camera) PC->SetViewTarget(Camera);
	const double Here = FPlatformTime::Seconds();
	const float Ms = float((Here - LastFrame) * 1000);
	LastFrame = Here;
	const double Past = Here - Began;
	const bool bShots = !Shots.IsEmpty();
	if (Now == INDEX_NONE || (bShots ? Shot == 3 : Past > Settle + Measure)) {
		if (Now != INDEX_NONE && !bShots) Tell(Runs[Now]);
		if (++Now >= Runs.Num()) {
			UE_LOG(LogTemp, Display, TEXT("CHICAGO_PEOPLE_DONE runs=%d"), Runs.Num());
			SetActorTickEnabled(false);
			UKismetSystemLibrary::QuitGame(this, PC, EQuitPreference::Quit, false);
			return;
		}
		Stand(Runs[Now]);
		for (TArray<float>* A : {&Frame, &Gpu, &Game, &Render, &Rhi}) A->Reset();
		Began = Here;
		Shot = 0;
		return;
	}
	Walk();
	if (Past < Settle) return;
	if (!bShots) {
		Frame.Add(Ms);
		Gpu.Add(FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles()));
		Game.Add(FPlatformTime::ToMilliseconds(GGameThreadTime));
		Render.Add(FPlatformTime::ToMilliseconds(GRenderThreadTime));
		Rhi.Add(FPlatformTime::ToMilliseconds(GRHIThreadTime));
	} else if (Shot < 2 && Past >= Settle + Shot) {
		if (!Shot) TellPlaces(Runs[Now]);
		FScreenshotRequest::RequestScreenshot(Shots / FString::Printf(TEXT("%s-%d.png"), *Runs[Now].Said, Shot), false, false);
		++Shot;
	} else if (Shot == 2 && Past >= Settle + 2) ++Shot;
}

void AChicagoPeopleTest::Tell(const FRun& Run) {
	for (TArray<float>* A : {&Frame, &Gpu, &Game, &Render, &Rhi}) A->Sort();
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_PEOPLE_RUN run=%s people=%d components=%d frames=%d frame50=%.3f frame95=%.3f frame99=%.3f gpu50=%.3f gpu95=%.3f gpu99=%.3f game50=%.3f render50=%.3f rhi50=%.3f"),
		*Run.Said, People.Num(), Groups.Num() + Singles.Num(), Frame.Num(), At(Frame, .5), At(Frame, .95), At(Frame, .99), At(Gpu, .5), At(Gpu, .95), At(Gpu, .99),
		At(Game, .5), At(Render, .5), At(Rhi, .5));
}

void AChicagoPeopleTest::TellPlaces(const FRun& Run) const {
	const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	for (int32 I = 0; I < People.Num(); ++I) {
		FVector2D Foot, Head;
		if (!PC->ProjectWorldLocationToScreen(People[I].At, Foot) || !PC->ProjectWorldLocationToScreen(People[I].At + FVector(0, 0, 180), Head)) continue;
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_PEOPLE_AT run=%s i=%d kind=%d metres=%.1f x=%.1f foot=%.1f head=%.1f"), *Run.Said, I, People[I].Kind, FVector::Dist(People[I].At, Camera->GetActorLocation()) / 100, Foot.X, Foot.Y, Head.Y);
	}
}
