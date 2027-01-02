#pragma once
// For web_slice/life_app.py alone: says where everybody is at given moments, read back from what draws them, and takes
// pictures from given places. Nothing of it exists unless the command line asks:
//   -ChicagoLifeClocks=0,12.5,300          hold the clock at each, and say where everybody is; then let it run while the
//                                          camera flies over the way of -ChicagoLifeFly=e,n,e,n (metres), and count them in every frame
//   -ChicagoLifeViews=name,e,n,up,heading,pitch,width,clock;...   -ChicagoLifeShots=<folder>   one picture each
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "ChicagoLifeTest.generated.h"

class ACameraActor;
class UChicagoLife;

UCLASS()
class CHICAGO4D_API UChicagoLifeTest : public UTickableWorldSubsystem {
	GENERATED_BODY()
public:
	virtual bool ShouldCreateSubsystem(UObject* Outer) const override;
	virtual void OnWorldBeginPlay(UWorld& World) override;
	virtual void Tick(float Delta) override;
	virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UChicagoLifeTest, STATGROUP_Tickables); }
	virtual bool DoesSupportWorldType(const EWorldType::Type Type) const override { return Type == EWorldType::Game; }
private:
	struct FView { FString Name; FVector At; FRotator Turn; float Wide, Clock; };
	void Tell(const UChicagoLife& Life, const TCHAR* How) const;
	void TellDresses(const UChicagoLife& Life) const;
	void Look(const FVector& At, const FRotator& Turn, float Wide);
	void Finish();

	UPROPERTY(Transient) TObjectPtr<ACameraActor> Camera;
	TArray<float> Clocks;
	TArray<FView> Views;
	TArray<FVector2D> Fly;
	FString Shots;
	float Settle = 6.f, Hold = 4.f, Waited = 0.f;
	int32 Step = 0, Frames = 0, Flown = 0, Wrong = 0, Changes = 0, Rests = 0, Smeared = 0;
	double WorstCm = 0, CostSum = 0, CostMost = 0;
	TArray<bool> WasNear;
	TArray<FTransform> WasAt;
	enum { Settling, AtClocks, Flying, Away, Back, Shooting, Done } Phase = Settling;
};
