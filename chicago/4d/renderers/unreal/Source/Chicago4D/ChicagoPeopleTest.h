#pragma once
// What a crowd of the web's people costs in a packaged app, and whether the engine's Instanced Skinned Mesh component
// draws and moves them. web_slice/people_test.py puts one of these in a small level of its own; no year holds one.
//
// -PeopleRuns=i0,i100,i500s,k100   what to stand up, one after another. i: instanced, in rows at 20, 60 and 110 m.
//   w: instanced, spread as on Lake Street in 1835, all in front of the camera. k and v: the same two with an ordinary
//   animated component for each person. p: the six, in a line, before their older figures. Then how many; then s when those
//   beyond 30 m cast a shadow too, m when half of them walk.
// -PeopleSettle=4 -PeopleMeasure=8   seconds to wait, and seconds to time each.
// -PeopleShots=<folder>   no timing: two pictures of each, a second apart, and where every person stands in them.
// -PeopleView=fov,x,y,z,yaw,pitch   another view, in degrees and metres. -PeopleLevels=30,60   metres to the next detail level.
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "InstanceDataTypes.h"
#include "ChicagoPeopleTest.generated.h"

class UAnimSequenceTransformProviderData;
class UInstancedSkinnedMeshComponent;
class USkeletalMesh;
class USkeletalMeshComponent;
class ACameraActor;

USTRUCT()
struct FChicagoPersonKind {
	GENERATED_BODY()
	UPROPERTY(EditAnywhere, Category=People) TObjectPtr<USkeletalMesh> Mesh;
	/** The movements the component plays, cooked into the app: first standing, then walking. */
	UPROPERTY(EditAnywhere, Category=People) TObjectPtr<UAnimSequenceTransformProviderData> Movements;
};

UCLASS()
class CHICAGO4D_API AChicagoPeopleTest : public AActor {
	GENERATED_BODY()
public:
	AChicagoPeopleTest();
	virtual void BeginPlay() override;
	virtual void Tick(float Delta) override;
	UPROPERTY(EditAnywhere, Category=People) TArray<FChicagoPersonKind> Kinds;

private:
	struct FRun { FString Said; TCHAR How = 'i'; int32 Count = 0; bool bFarShadows = false, bWalk = false; };
	struct FPerson { FVector At; float Yaw = 0; int32 Kind = 0, Group = INDEX_NONE; FPrimitiveInstanceId Id; bool bWalks = false; };
	void Stand(const FRun& Run);
	void Clear();
	void Lay(const FRun& Run);
	void Walk();
	void Tell(const FRun& Run);
	void TellPlaces(const FRun& Run) const;

	UPROPERTY(Transient) TArray<TObjectPtr<UInstancedSkinnedMeshComponent>> Groups;
	UPROPERTY(Transient) TArray<TObjectPtr<USkeletalMeshComponent>> Singles;
	UPROPERTY(Transient) TObjectPtr<ACameraActor> Camera;
	TArray<FRun> Runs;
	TArray<FPerson> People;
	TArray<float> Frame, Gpu, Game, Render, Rhi;
	TArray<float> Levels;
	FString Shots;
	float Fov = 90.f, Settle = 4.f, Measure = 8.f;
	double Began = 0, LastFrame = 0;
	int32 Now = INDEX_NONE, Shot = 0;
};
