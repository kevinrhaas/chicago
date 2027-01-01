#include "ChicagoWalker.h"
#include "ChicagoMouse.h"
#include "ChicagoPlacesComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "HAL/PlatformTime.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "DynamicRHI.h"
#include "RenderTimer.h"
AChicagoWalker::AChicagoWalker() {
 PrimaryActorTick.bCanEverTick = true;
 GetCapsuleComponent()->InitCapsuleSize(34.f, 96.f);
 UCameraComponent* Camera=CreateDefaultSubobject<UCameraComponent>(TEXT("Eyes"));
 Camera->SetupAttachment(GetCapsuleComponent()); Camera->SetRelativeLocation(FVector(0,0,64)); Camera->bUsePawnControlRotation=true;
 GetCharacterMovement()->MaxWalkSpeed=300.f; GetCharacterMovement()->JumpZVelocity=420.f;
 GetCharacterMovement()->MaxStepHeight=40.f;
 bUseControllerRotationYaw=true;
}
void AChicagoWalker::BeginPlay() {
 Super::BeginPlay();
 bWalkTest = FParse::Param(FCommandLine::Get(), TEXT("ChicagoWalkTest"));
 TestStart = GetActorLocation();
 if (bWalkTest) {
  // The same reading the map does on M, so that a walk says which year the app shows and whether it has its places.
  FChicagoPlaceBook Book; FString Error;
  ChicagoPlaces::LoadForLevel(UGameplayStatics::GetCurrentLevelName(this), Book, Error);
  TraceSolid(); LoadRoute();
 }
 // Game-only input would freeze the pointer of whoever is at the Mac in a test or a streamed run.
 if(ChicagoMouse::Whose() != EChicagoMouse::Here) return;
 if(APlayerController* PC=Cast<APlayerController>(GetController())) { PC->SetInputMode(FInputModeGameOnly()); PC->bShowMouseCursor=false; }
}
void AChicagoWalker::Tick(float DeltaSeconds) {
 Super::Tick(DeltaSeconds);
 // An opt-in packaged integration check uses the same movement path as WASD.
 // It never teleports, changes movement mode, or disables collision.
 if (!bWalkTest) return;
 if (bRoute) { FollowRoute(DeltaSeconds); return; }
 if (Controller) Controller->SetControlRotation(FRotator(0.f, 90.f, 0.f));
 TestSeconds += DeltaSeconds;
 if (TestSeconds >= 2.f && TestSeconds < 16.f) Forward(1.f);
 if (TestSeconds >= 16.f && TestSeconds < 20.f) Forward(-1.f);
 const int32 Second = FMath::FloorToInt(TestSeconds);
 if (Second != LastTestSecond) {
  LastTestSecond = Second;
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_TEST second=%d location=%s speed=%.2f walking=%d"),
   Second, *GetActorLocation().ToString(), GetVelocity().Size(), GetCharacterMovement()->IsMovingOnGround());
 }
 if (TestSeconds >= 21.f) {
  const bool bPassed = GetCharacterMovement()->IsMovingOnGround()
   && FVector::Dist2D(TestStart, GetActorLocation()) > 100.f
   && FMath::Abs(GetActorLocation().Z - TestStart.Z) < 300.f;
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_TEST_RESULT %s"), bPassed ? TEXT("PASS") : TEXT("FAIL"));
  Quit();
 }
}
// -ChicagoTraces=e,n,up,e,n,up;... says what a walker's body would meet along each line, in metres. The
// builder sends lines through blades of grass, which must not be solid (check_walk_route.plant_rays).
void AChicagoWalker::TraceSolid() {
 FString Text; TArray<FString> Lines, P;
 if (!FParse::Value(FCommandLine::Get(), TEXT("ChicagoTraces="), Text, false)) return;
 Text.ParseIntoArray(Lines, TEXT(";"));
 FCollisionQueryParams Params(FName(TEXT("ChicagoTraces")), true, this);
 for (int32 I = 0; I < Lines.Num(); ++I) {
  Lines[I].ParseIntoArray(P, TEXT(","));
  if (P.Num() != 6) { UE_LOG(LogTemp, Display, TEXT("CHICAGO_TRACE %d unreadable"), I); continue; }
  const auto At = [&P](int32 K) { return FVector(FCString::Atod(*P[K]) * 100.0, -FCString::Atod(*P[K + 1]) * 100.0, FCString::Atod(*P[K + 2]) * 100.0); };
  FHitResult Hit;
  const bool bHit = GetWorld()->LineTraceSingleByChannel(Hit, At(0), At(3), ECC_Pawn, Params);
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_TRACE %d cm=%.2f on=%s"), I, bHit ? Hit.Distance : -1.f, bHit ? *GetNameSafe(Hit.GetComponent() ? Hit.GetComponent()->GetOwner() : nullptr) : TEXT("nothing"));
 }
}
// The route is the text web_slice/check_walk_route.py reads: `name, east_m, north_m[, pause_s]` lines,
// with `# pace: <m/s>` and `# measure: <from> > <to>` among the comments. -ChicagoWalkPoints= takes the
// same waypoints on the command line, parted by semicolons. The level is x east, y south, centimetres.
void AChicagoWalker::LoadRoute() {
 FString File, Text;
 const bool bInline = FParse::Value(FCommandLine::Get(), TEXT("ChicagoWalkPoints="), Text, false);
 const bool bFile = !bInline && FParse::Value(FCommandLine::Get(), TEXT("ChicagoWalkRoute="), File, false);
 if (!bInline && !bFile) return;
 bRoute = true;
 if (bFile && !FFileHelper::LoadFileToString(Text, *File)) { EndRoute(*FString::Printf(TEXT("cannot read route %s"), *File)); return; }
 float Metres = GetCharacterMovement()->MaxWalkSpeed / 100.f;
 TArray<FString> Lines, Parts;
 Text.Replace(TEXT(";"), TEXT("\n")).ParseIntoArrayLines(Lines);
 for (FString Line : Lines) {
  Line.TrimStartAndEndInline();
  if (Line.StartsWith(TEXT("#"))) {
   FString Key, Value;
   if (Line.RightChop(1).Split(TEXT(":"), &Key, &Value)) {
    Key.TrimStartAndEndInline(); Value.TrimStartAndEndInline();
    if (Key == TEXT("pace")) Metres = FCString::Atof(*Value);
    if (Key == TEXT("measure") && Value.Split(TEXT(">"), &MeasureFrom, &MeasureTo)) { MeasureFrom.TrimStartAndEndInline(); MeasureTo.TrimStartAndEndInline(); }
   }
   continue;
  }
  if (Line.IsEmpty()) continue;
  Line.ParseIntoArray(Parts, TEXT(","), false);
  for (FString& P : Parts) P.TrimStartAndEndInline();
  if (Parts.Num() < 3 || Parts.Num() > 5 || Parts[0].IsEmpty() || !Parts[1].IsNumeric() || !Parts[2].IsNumeric()
   || (Parts.Num() > 3 && !Parts[3].IsNumeric()) || (Parts.Num() > 4 && !Parts[4].IsNumeric())) { EndRoute(*FString::Printf(TEXT("bad waypoint '%s'"), *Line)); return; }
  FWaypoint W;
  W.Name = Parts[0];
  W.At = FVector2D(FCString::Atod(*Parts[1]) * 100.0, -FCString::Atod(*Parts[2]) * 100.0);
  W.Pause = Parts.Num() > 3 ? FCString::Atof(*Parts[3]) : 0.f;
  if (Parts.Num() > 4) W.Face = FCString::Atof(*Parts[4]) - 90.f; // compass bearing to this frame: east is 0, south is 90
  Route.Add(W);
 }
 if (Route.IsEmpty()) { EndRoute(TEXT("the route has no waypoints")); return; }
 FParse::Value(FCommandLine::Get(), TEXT("ChicagoWalkPace="), Metres);
 if (MeasureFrom.IsEmpty()) { MeasureFrom = Route[0].Name; MeasureTo = Route.Last().Name; }
 const auto Named = [this](const FString& N) { return Route.ContainsByPredicate([&N](const FWaypoint& W) { return W.Name == N; }); };
 if (!Named(MeasureFrom) || !Named(MeasureTo)) { EndRoute(TEXT("the measured part names a waypoint the route does not have")); return; }
 // Never faster than a player can walk: the axis is held between nothing and a pressed W key.
 Pace = FMath::Clamp(Metres * 100.f / GetCharacterMovement()->MaxWalkSpeed, 0.1f, 1.f);
 LastAt = GetActorLocation(); LowestZ = HighestZ = LastAt.Z;
 BestDistance = TNumericLimits<float>::Max();
 UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_ROUTE waypoints=%d axis=%.3f pace=%.2f measure=%s>%s"),
  Route.Num(), Pace, Pace * GetCharacterMovement()->MaxWalkSpeed / 100.f, *MeasureFrom, *MeasureTo);
}
void AChicagoWalker::FollowRoute(float DeltaSeconds) {
 if (bRouteOver) { Quit(); return; } // a route refused in BeginPlay has no player to quit with yet
 const double Now = FPlatformTime::Seconds();
 const float Ms = LastFrameAt > 0.0 ? float((Now - LastFrameAt) * 1000.0) : 0.f;
 LastFrameAt = Now;
 TestSeconds += DeltaSeconds;
 const FVector At = GetActorLocation();
 const float Moved = FVector::Dist2D(At, LastAt);
 LastAt = At; Walked += Moved;
 if (bMeasuring) { MeasuredWalk += Moved; MeasuredSeconds += DeltaSeconds; if (Ms > 0.f) { FrameMs.Add(Ms); GpuMs.Add(FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles())); GameMs.Add(FPlatformTime::ToMilliseconds(GGameThreadTime)); RenderMs.Add(FPlatformTime::ToMilliseconds(GRenderThreadTime)); } }
 // A long frame says when and where it was: a film's fixed steps all take long and say nothing.
 if (Ms > 40.f && !FApp::UseFixedTimeStep())
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_LONG_FRAME ms=%.2f e=%.2f n=%.2f seconds=%.2f walked=%.2f measuring=%d"),
   Ms, At.X / 100.0, -At.Y / 100.0, TestSeconds, Walked / 100.f, bMeasuring ? 1 : 0);
 const bool bGround = GetCharacterMovement()->IsMovingOnGround();
 if (bGround) { LowestZ = FMath::Min(LowestZ, At.Z); HighestZ = FMath::Max(HighestZ, At.Z); }

 // The first two seconds settle the walker on the ground, as in the short test.
 AirSeconds = bGround ? 0.f : AirSeconds + DeltaSeconds;
 if (TestSeconds > 2.f && AirSeconds > 1.f) { EndRoute(TEXT("fell")); return; }
 if (At.Z < TestStart.Z - 300.f) { EndRoute(TEXT("fell below the start by 3 m")); return; }

 const FWaypoint& W = Route[Target];
 const FVector2D To = W.At - FVector2D(At.X, At.Y);
 const float Distance = To.Size();
 const int32 Second = FMath::FloorToInt(TestSeconds);
 if (Second != LastTestSecond) {
  LastTestSecond = Second;
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_AT second=%d e=%.2f n=%.2f z=%.2f to=%s left=%.2f walked=%.2f speed=%.2f walking=%d frame_ms=%.2f"),
   Second, At.X / 100.0, -At.Y / 100.0, At.Z / 100.0, *W.Name, Distance / 100.f, Walked / 100.f, GetVelocity().Size() / 100.0, bGround, Ms);
 }
 if (TestSeconds < 2.f) return;

 if (PauseLeft > 0.f) {
  PauseLeft -= DeltaSeconds;
  if (W.Face.IsSet() && Controller)
   Controller->SetControlRotation(FRotator(0.f, FMath::FixedTurn(float(Controller->GetControlRotation().Yaw), W.Face.GetValue(), 150.f * DeltaSeconds), 0.f));
  if (PauseLeft > 0.f) return;
  if (++Target >= Route.Num()) { EndRoute(nullptr); return; }
  BestDistance = TNumericLimits<float>::Max(); StuckSeconds = 0.f;
  return;
 }
 if (Distance < 25.f) {
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_WAYPOINT %d/%d %s e=%.2f n=%.2f z=%.2f seconds=%.2f walked=%.2f"),
   Target + 1, Route.Num(), *W.Name, At.X / 100.0, -At.Y / 100.0, At.Z / 100.0, TestSeconds, Walked / 100.f);
  if (!bMeasured && !bMeasuring && W.Name == MeasureFrom) bMeasuring = true;
  else if (bMeasuring && W.Name == MeasureTo) { bMeasuring = false; bMeasured = true; }
  PauseLeft = FMath::Max(W.Pause, KINDA_SMALL_NUMBER);
  return;
 }
 // Half a metre nearer within six seconds, or the way is blocked.
 if (Distance < BestDistance - 50.f) { BestDistance = Distance; StuckSeconds = 0.f; }
 else if ((StuckSeconds += DeltaSeconds) > 6.f) {
  EndRoute(*FString::Printf(TEXT("stuck %.2f m short of %s at e=%.2f n=%.2f z=%.2f"), Distance / 100.f, *W.Name, At.X / 100.0, -At.Y / 100.0, At.Z / 100.0));
  return;
 }
 // Turn the head as a mouse does, at up to 150 degrees a second, then walk the way it faces.
 if (!Controller) return;
 const float Aim = FMath::RadiansToDegrees(FMath::Atan2(To.Y, To.X));
 const float Yaw = FMath::FixedTurn(float(Controller->GetControlRotation().Yaw), Aim, 150.f * DeltaSeconds);
 Controller->SetControlRotation(FRotator(0.f, Yaw, 0.f));
 if (FMath::Abs(FMath::FindDeltaAngleDegrees(Yaw, Aim)) < 5.f) Forward(FMath::Min(Pace, FMath::Max(0.1f, Distance / 100.f)));
}
void AChicagoWalker::EndRoute(const TCHAR* Failure) {
 bRouteOver = true;
 FString Why = Failure ? Failure : TEXT("");
 if (Why.IsEmpty() && !bMeasured) Why = TEXT("the measured part was never finished");
 if (FrameMs.Num() > 1) {
  double Sum = 0.0; for (float F : FrameMs) Sum += F;
  FrameMs.Sort();
  const auto At = [this](double Q) { return FrameMs[FMath::Clamp(FMath::CeilToInt(Q * FrameMs.Num()) - 1, 0, FrameMs.Num() - 1)]; };
  UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_FRAMES frames=%d mean_ms=%.2f p50_ms=%.2f p95_ms=%.2f p99_ms=%.2f max_ms=%.2f"),
   FrameMs.Num(), Sum / FrameMs.Num(), At(0.50), At(0.95), At(0.99), FrameMs.Last());
  for (const auto& [Name, Ran] : {MakeTuple(TEXT("gpu"), &GpuMs), MakeTuple(TEXT("game"), &GameMs), MakeTuple(TEXT("render"), &RenderMs)}) {
   double All = 0.0; for (float F : *Ran) All += F;
   Ran->Sort();
   const auto Of = [T = Ran](double Q) { return (*T)[FMath::Clamp(FMath::CeilToInt(Q * T->Num()) - 1, 0, T->Num() - 1)]; };
   UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_TIMES of=%s mean_ms=%.3f p50_ms=%.3f p95_ms=%.3f p99_ms=%.3f"), Name, All / Ran->Num(), Of(0.50), Of(0.95), Of(0.99));
  }
 }
 UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_ROUTE_SUMMARY reached=%d/%d measured_m=%.2f measured_seconds=%.2f walked_m=%.2f seconds=%.2f low_z=%.2f high_z=%.2f"),
  Failure ? Target : Route.Num(), Route.Num(), MeasuredWalk / 100.f, MeasuredSeconds, Walked / 100.f, TestSeconds, LowestZ / 100.f, HighestZ / 100.f);
 UE_LOG(LogTemp, Display, TEXT("CHICAGO_WALK_TEST_RESULT %s"), Why.IsEmpty() ? TEXT("PASS") : *(TEXT("FAIL ") + Why));
 Quit();
}
void AChicagoWalker::SetupPlayerInputComponent(UInputComponent* Input) {
 Super::SetupPlayerInputComponent(Input);
 // A background integration run must not consume the owner's keyboard/mouse.
 if (FParse::Param(FCommandLine::Get(), TEXT("ChicagoWalkTest"))) return;
 UChicagoPlacesComponent::Install(this,Input);
 Input->BindAxis("Forward",this,&AChicagoWalker::Forward); Input->BindAxis("Right",this,&AChicagoWalker::Right);
 Input->BindAxis("LookX",this,&AChicagoWalker::LookX); Input->BindAxis("LookY",this,&AChicagoWalker::LookY);
 Input->BindAction("Jump",IE_Pressed,this,&ACharacter::Jump); Input->BindAction("Jump",IE_Released,this,&ACharacter::StopJumping);
}
void AChicagoWalker::Forward(float V) { AddMovementInput(FRotationMatrix(FRotator(0,GetControlRotation().Yaw,0)).GetUnitAxis(EAxis::X),V); }
void AChicagoWalker::Right(float V) { AddMovementInput(FRotationMatrix(FRotator(0,GetControlRotation().Yaw,0)).GetUnitAxis(EAxis::Y),V); }
void AChicagoWalker::LookX(float V) { AddControllerYawInput(V); }
void AChicagoWalker::LookY(float V) { AddControllerPitchInput(V); }
void AChicagoWalker::Quit() { UKismetSystemLibrary::QuitGame(this,Cast<APlayerController>(GetController()),EQuitPreference::Quit,false); }
void AChicagoHUD::DrawHUD() {
 Super::DrawHUD(); if(!Canvas) return;
 DrawRect(FLinearColor(0,0,0,0.65f),12,12,590,62);
 const FString Year = ChicagoPlaces::YearShown(UGameplayStatics::GetCurrentLevelName(this));
 DrawText(FString::Printf(TEXT("CHICAGO %s| Development preview"), *(Year.IsEmpty() ? Year : Year + TEXT(" "))),FLinearColor::White,24,20,GEngine->GetSmallFont(),1.2f);
 DrawText(TEXT("WASD: walk   Mouse: look   Space: jump   E: inspect   M: map   Esc: pause"),FLinearColor::White,24,47,GEngine->GetSmallFont());
}
AChicagoGameMode::AChicagoGameMode() { DefaultPawnClass=AChicagoWalker::StaticClass(); HUDClass=AChicagoHUD::StaticClass(); }
