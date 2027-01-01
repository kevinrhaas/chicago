#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "ChicagoWalker.generated.h"
UCLASS()
class CHICAGO4D_API AChicagoWalker : public ACharacter {
 GENERATED_BODY()
public:
 AChicagoWalker();
 virtual void SetupPlayerInputComponent(UInputComponent* Input) override;
 virtual void BeginPlay() override;
 virtual void Tick(float DeltaSeconds) override;
private:
 void Forward(float Value); void Right(float Value); void LookX(float Value); void LookY(float Value);
 void Quit();
 bool bWalkTest = false;
 float TestSeconds = 0.f;
 int32 LastTestSecond = -1;
 FVector TestStart = FVector::ZeroVector;

 // -ChicagoWalkTest with -ChicagoWalkRoute=<file>: follow named waypoints on foot (T-3908).
 struct FWaypoint { FString Name; FVector2D At = FVector2D::ZeroVector; float Pause = 0.f; TOptional<float> Face; };
 void LoadRoute(); void TraceSolid(); void FollowRoute(float DeltaSeconds); void EndRoute(const TCHAR* Failure);
 TArray<FWaypoint> Route;
 bool bRoute = false; bool bRouteOver = false;
 FString MeasureFrom, MeasureTo;
 int32 Target = 0;
 float Pace = 1.f;              // the Forward axis value; 1 is a held W key
 float PauseLeft = 0.f, AirSeconds = 0.f, StuckSeconds = 0.f, BestDistance = 0.f;
 float Walked = 0.f, MeasuredWalk = 0.f, MeasuredSeconds = 0.f;
 bool bMeasuring = false, bMeasured = false;
 FVector LastAt = FVector::ZeroVector;
 float LowestZ = 0.f, HighestZ = 0.f;
 double LastFrameAt = 0.0;
 TArray<float> FrameMs;         // wall-clock frame times inside the measured part
 TArray<float> GpuMs, GameMs, RenderMs;	// and the graphics chip's, the game thread's and the render thread's own
};
UCLASS()
class CHICAGO4D_API AChicagoHUD : public AHUD {
 GENERATED_BODY()
public: virtual void DrawHUD() override;
};
UCLASS()
class CHICAGO4D_API AChicagoGameMode : public AGameModeBase {
 GENERATED_BODY()
public: AChicagoGameMode();
};
