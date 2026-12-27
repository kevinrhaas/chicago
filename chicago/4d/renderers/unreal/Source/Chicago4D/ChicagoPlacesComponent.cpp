#include "ChicagoPlacesComponent.h"
#include "SChicagoPlaces.h"
#include "CollisionQueryParams.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/PlayerInput.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Slate/SceneViewport.h"
#include "Styling/CoreStyle.h"
#include "UnrealClient.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SViewport.h"
#include "Widgets/Text/STextBlock.h"

UChicagoPlacesComponent::UChicagoPlacesComponent() {
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.bTickEvenWhenPaused = true;	// the played check goes on behind the pause screen
	Model = MakeShared<FChicagoPlacesModel>();
}

UChicagoPlacesComponent* UChicagoPlacesComponent::Install(APawn* Pawn, UInputComponent* Input) {
	if (!Pawn || !Input) return nullptr;
	UChicagoPlacesComponent* Made = Pawn->FindComponentByClass<UChicagoPlacesComponent>();
	if (!Made) {
		Made = NewObject<UChicagoPlacesComponent>(Pawn, TEXT("Places"));
		Made->RegisterComponent();
		FParse::Value(FCommandLine::Get(), TEXT("ChicagoPlacesTest="), Made->JourneyQuery);
		Made->JourneyQuery.ReplaceCharInline(TEXT('_'), TEXT(' '));
	}
	Input->BindKey(EKeys::M, IE_Pressed, Made, &UChicagoPlacesComponent::Toggle);
	Input->BindKey(EKeys::E, IE_Pressed, Made, &UChicagoPlacesComponent::Inspect);
	Input->BindAction("Quit", IE_Pressed, Made, &UChicagoPlacesComponent::Pause);
	return Made;
}

APlayerController* UChicagoPlacesComponent::Player() const {
	const APawn* Pawn = Cast<APawn>(GetOwner());
	return Pawn ? Cast<APlayerController>(Pawn->GetController()) : nullptr;
}
FChicagoVisitor UChicagoPlacesComponent::Where() const {
	const APlayerController* PC = Player();
	return FChicagoVisitor::FromWorld(GetOwner()->GetActorLocation(), PC ? PC->GetControlRotation().Yaw : GetOwner()->GetActorRotation().Yaw);
}

void UChicagoPlacesComponent::Load() {
	if (bLoaded) return;
	bLoaded = true;
	const FString Scene = ChicagoPlaces::SceneForLevel(UGameplayStatics::GetCurrentLevelName(this));
	TSharedPtr<FChicagoPlaceBook> Book = MakeShared<FChicagoPlaceBook>();
	FString Error;
	const bool bRead = Book->LoadFile(FPaths::ProjectContentDir() / TEXT("ChicagoData") / FString::Printf(TEXT("places_%s.json"), *Scene), Error);
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES scene=%s places=%d sources=%d %s"), *Scene, Book->Places.Num(), Book->Sources.Num(), *Error);
	Model->SetBook(bRead ? Book : nullptr, Error);
}

void UChicagoPlacesComponent::Toggle() { if (IsOpen()) Close(); else Open(); }

void UChicagoPlacesComponent::Open() {
	APlayerController* PC = Player();
	UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr;
	if (IsOpen() || !PC || !View) return;
	Load();
	Model->Open(Where());
	SAssignNew(Widget, SChicagoPlaces).Model(Model).OpenedBy(EKeys::M)
		.OnClosed(FSimpleDelegate::CreateUObject(this, &UChicagoPlacesComponent::Close))
		.OnJump(FOnChicagoJump::CreateLambda([this](int32 Place) { JumpTo(Place); }));
	View->AddViewportWidgetContent(Widget.ToSharedRef(), 10);
	HandOver(Widget->SearchField());
}

void UChicagoPlacesComponent::HandOver(const TSharedPtr<SWidget>& Focus) {
	APlayerController* PC = Player();
	// A key held down now never sends the game its release: let go of them all.
	PC->FlushPressedKeys();
	FInputModeUIOnly Mode;
	Mode.SetWidgetToFocus(Focus);
	Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
	PC->SetInputMode(Mode);
	PC->SetShowMouseCursor(true);
}
void UChicagoPlacesComponent::HandBack() {
	APlayerController* PC = Player();
	if (!PC) return;
	PC->FlushPressedKeys();
	PC->SetInputMode(FInputModeGameOnly());
	PC->SetShowMouseCursor(false);
	LeaveMouse();
}

/**
 * Keeps a test or a streamed run off this Mac's own pointer (see EChicagoMouse). A test does not look around
 * at all. A streamed run does: the game view holds Slate's mouse, so what the page sends turns the view, but
 * never asks for the high-precision mode that would detach the real pointer.
 */
void UChicagoPlacesComponent::LeaveMouse() {
	APlayerController* PC = Player();
	UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr;
	if (Mouse == EChicagoMouse::Here || !PC || !View || !View->GetGameViewportWidget()) return;
	const TSharedRef<SViewport> Game = View->GetGameViewportWidget().ToSharedRef();
	const bool bWalking = !IsOpen() && !IsPaused();
	const bool bStreamed = Mouse == EChicagoMouse::Browser;
	if (!bStreamed && !PC->IsLookInputIgnored()) PC->SetIgnoreLookInput(true);
	const TSharedPtr<GenericApplication> Mac = FSlateApplication::Get().GetPlatformApplication();
	const bool bTaken = Mac && Mac->IsUsingHighPrecisionMouseMode();
	if (bTaken && !bMouseTaken) UE_LOG(LogTemp, Warning, TEXT("CHICAGO_MOUSE_TAKEN an unattended run held this Mac's mouse; it is being let go"));
	bMouseTaken |= bTaken;
	if (bTaken || View->GetMouseCaptureMode() != EMouseCaptureMode::NoCapture || (bStreamed && bWalking && !Game->HasMouseCapture())) {
		View->SetMouseCaptureMode(EMouseCaptureMode::NoCapture);
		View->SetMouseLockMode(EMouseLockMode::DoNotLock);
		// What the input mode asked of Slate is still waiting here: ask for this instead.
		FReply& Asked = PC->GetLocalPlayer()->GetSlateOperations();
		Asked = FReply::Handled().ReleaseMouseLock();
		if (bStreamed && bWalking && !bTaken) Asked.CaptureMouse(Game); else Asked.ReleaseMouseCapture();
		if (bWalking) Asked.SetUserFocus(Game);
	}
}

void UChicagoPlacesComponent::Close() {
	if (!IsOpen()) return;
	Model->Close();
	if (UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr) View->RemoveViewportWidgetContent(Widget.ToSharedRef());
	Widget.Reset();
	HandBack();
}

void UChicagoPlacesComponent::Pause() {
	UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr;
	if (bEscRepeats || IsOpen() || IsPaused() || !Player() || !View) return;
	SAssignNew(PauseScreen, SChicagoPause)
		.OnResume(FSimpleDelegate::CreateUObject(this, &UChicagoPlacesComponent::Resume))
		.OnPlaces(FSimpleDelegate::CreateWeakLambda(this, [this] { Resume(); Open(); }))
		.OnRestart(FSimpleDelegate::CreateUObject(this, &UChicagoPlacesComponent::Restart))
		.OnQuit(FSimpleDelegate::CreateUObject(this, &UChicagoPlacesComponent::Quit));
	View->AddViewportWidgetContent(PauseScreen.ToSharedRef(), 20);
	UGameplayStatics::SetGamePaused(this, true);
	HandOver(PauseScreen->First());
}
void UChicagoPlacesComponent::Resume() {
	if (!IsPaused()) return;
	if (UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr) View->RemoveViewportWidgetContent(PauseScreen.ToSharedRef());
	PauseScreen.Reset();
	UGameplayStatics::SetGamePaused(this, false);
	HandBack();
}
void UChicagoPlacesComponent::Restart() { Resume(); UGameplayStatics::OpenLevel(this, FName(*UGameplayStatics::GetCurrentLevelName(this))); }
void UChicagoPlacesComponent::Quit() { UKismetSystemLibrary::QuitGame(this, Player(), EQuitPreference::Quit, false); }

int32 UChicagoPlacesComponent::LookedAt() const {
	const APlayerController* PC = Player();
	const FChicagoPlaceBook* Book = Model->Book();
	if (!PC || !Book) return INDEX_NONE;
	FVector Eye; FRotator Look;
	PC->GetPlayerViewPoint(Eye, Look);
	const FVector Ahead = Look.Vector();
	FHitResult Hit;
	if (!GetWorld()->LineTraceSingleByChannel(Hit, Eye, Eye + Ahead * 25000., ECC_Visibility, FCollisionQueryParams(SCENE_QUERY_STAT(ChicagoAim), true, GetOwner()))) return INDEX_NONE;
	// A wall may stand a little proud of its recorded outline: look just past it, too. The ground gets no such help.
	for (const double Past : {5., 60., 150.}) {
		const int32 Found = Book->At(FChicagoVisitor::FromWorld(Hit.ImpactPoint + Ahead.GetSafeNormal2D() * Past, 0.).At, 0.);
		if (Found != INDEX_NONE) return Found;
		if (Hit.ImpactNormal.Z > 0.7) break;
	}
	return INDEX_NONE;
}
void UChicagoPlacesComponent::Inspect() {
	Load();
	const int32 Found = LookedAt();
	if (Found == INDEX_NONE) { AimText = TEXT("Nothing there. Try a building."); AimHold = 2.f; return; }
	Open();
	if (IsOpen()) Model->OpenAt(Where(), Found);
}

void UChicagoPlacesComponent::EndPlay(const EEndPlayReason::Type Reason) {
	Close(); Resume();
	if (UGameViewportClient* View = Aim && GetWorld() ? GetWorld()->GetGameViewport() : nullptr) {
		View->RemoveViewportWidgetContent(Aim.ToSharedRef());
		View->OnInputKey().Remove(KeyWatch);
	}
	Aim.Reset();
	Super::EndPlay(Reason);
}

/** The deepest solid thing far below the walker's feet, such as the flat base some towns are laid on. */
double UChicagoPlacesComponent::BaseBelow() const {
	const ACharacter* Walker = Cast<ACharacter>(GetOwner());
	if (!Walker) return -MAX_dbl;
	const UCapsuleComponent* Capsule = Walker->GetCapsuleComponent();
	const FCollisionQueryParams Params(SCENE_QUERY_STAT(ChicagoBase), false, Walker);
	const FCollisionResponseParams Responses(Capsule->GetCollisionResponseToChannels());
	const FVector At = Walker->GetActorLocation();
	const double Feet = At.Z - Capsule->GetScaledCapsuleHalfHeight();
	double Z = Feet + 10.;
	FHitResult Hit;
	for (int32 I = 0; I < 8 && GetWorld()->LineTraceSingleByChannel(Hit, FVector(At.X, At.Y, Z), FVector(At.X, At.Y, -20000.), Capsule->GetCollisionObjectType(), Params, Responses); ++I) Z = Hit.ImpactPoint.Z - 5.;
	return Z < Feet - 150. ? Z + 5. : -MAX_dbl;
}

TOptional<FVector> UChicagoPlacesComponent::StandAt(const FVector2D& EastNorth) const {
	const ACharacter* Walker = Cast<ACharacter>(GetOwner());
	if (!Walker) return {};
	const UCapsuleComponent* Capsule = Walker->GetCapsuleComponent();
	FCollisionQueryParams Params(SCENE_QUERY_STAT(ChicagoStand), false, Walker);
	const FCollisionResponseParams Responses(Capsule->GetCollisionResponseToChannels());
	const ECollisionChannel Channel = Capsule->GetCollisionObjectType();
	constexpr double Top = 50000., Bottom = -20000.;
	auto Down = [&](double From, FHitResult& Hit) {
		return GetWorld()->LineTraceSingleByChannel(Hit, ChicagoPlaces::ToWorld(EastNorth, From), ChicagoPlaces::ToWorld(EastNorth, Bottom), Channel, Params, Responses);
	};
	FHitResult Ground;
	auto Refuse = [&](const TCHAR* Why, const FHitResult& Hit) {
		if (Refusals++ < 3) UE_LOG(LogTemp, Display, TEXT("CHICAGO_JUMP_REFUSED %s at %s: %s, %s"), Why, *EastNorth.ToString(), *GetNameSafe(Hit.GetActor()), *Hit.ImpactPoint.ToString());
		return TOptional<FVector>();
	};
	if (!Down(Top, Ground)) return Refuse(TEXT("no ground"), Ground);
	if (Ground.ImpactNormal.Z < Walker->GetCharacterMovement()->GetWalkableFloorZ()) return Refuse(TEXT("too steep"), Ground);
	// Anything solid well below means this is a roof, an awning or a bough, not the ground. The flat base
	// that also lies under the walker's own feet does not count: 1904 has one 4 m under every street.
	const double Base = BaseBelow();
	double Z = Ground.ImpactPoint.Z;
	FHitResult Under;
	for (int32 I = 0; I < 6 && Down(Z - 5., Under); ++I) {
		Z = Under.ImpactPoint.Z;
		if (FMath::Abs(Z - Base) < 5.) break;
		if (Ground.ImpactPoint.Z - Z > 150.) return Refuse(TEXT("something solid well below"), Under);
	}
	const float Half = Capsule->GetScaledCapsuleHalfHeight(), Radius = Capsule->GetScaledCapsuleRadius();
	// A slope or a kerb under the rim lifts the capsule; the walker settles onto the ground itself.
	for (const double Lift : {3., 15., 30.}) {
		const FVector At(Ground.ImpactPoint.X, Ground.ImpactPoint.Y, Ground.ImpactPoint.Z + Half + Lift);
		if (!GetWorld()->OverlapBlockingTestByChannel(At, FQuat::Identity, Channel, FCollisionShape::MakeCapsule(Radius, Half), Params, Responses)) return At;
	}
	return Refuse(TEXT("no room"), Ground);
}

bool UChicagoPlacesComponent::JumpTo(int32 Place) {
	Load();
	ACharacter* Walker = Cast<ACharacter>(GetOwner());
	const FChicagoPlaceBook* Book = Model->Book();
	if (!Walker || !Book || !Book->Places.IsValidIndex(Place)) return false;
	const FChicagoPlace& P = Book->Places[Place];
	Refusals = 0;
	const TOptional<FVector> Stand = ChicagoPlaces::FindStand(*Book, Place, Where().At, [this](const FVector2D& At) { return StandAt(At); });
	if (!Stand) {
		Model->SetMessage(P.bPlaced ? TEXT("There is no open ground to stand on there in this build, so you have not moved.") : TEXT("No position is recorded for this one, so you have not moved."));
		return false;
	}
	const FVector Look = ChicagoPlaces::ToWorld(P.At, Stand->Z) - *Stand;
	// A place with no building in the way is stood on: keep the viewpoint's own bearing.
	const double Yaw = Look.Size2D() > 50. ? Look.Rotation().Yaw : P.bHasBearing ? P.Bearing - 90. : Walker->GetControlRotation().Yaw;
	const FVector From = Walker->GetActorLocation();
	if (!Walker->TeleportTo(*Stand, FRotator(0., Yaw, 0.))) {
		Model->SetMessage(TEXT("There is no open ground to stand on there in this build, so you have not moved."));
		return false;
	}
	Walker->GetCharacterMovement()->StopMovementImmediately();
	if (APlayerController* PC = Player()) PC->SetControlRotation(FRotator(0., Yaw, 0.));
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_JUMP place=\"%s\" from=%s to=%s (a jump, not a walk)"), *P.Name, *From.ToString(), *Stand->ToString());
	Close();
	return true;
}

void UChicagoPlacesComponent::TickComponent(float Delta, ELevelTick Type, FActorComponentTickFunction* Function) {
	Super::TickComponent(Delta, Type, Function);
	LeaveMouse();
	if (IsOpen()) Model->Visitor = Where();
	else if ((AimHold -= Delta) <= 0.f && (AimClock -= Delta) <= 0.f) {
		AimClock = 0.2f;
		Load();
		const int32 Found = LookedAt();
		AimText = Found == INDEX_NONE ? FString() : Model->Book()->Places[Found].Name + TEXT("   E: open its card");
	}
	if (!Aim && Player() && GetWorld()->GetGameViewport()) {
		SAssignNew(Aim, SOverlay)
			.Visibility_Lambda([this] { return IsOpen() || IsPaused() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)[
				SNew(SBox).WidthOverride(4.f).HeightOverride(4.f)[SNew(SImage).Image(FCoreStyle::Get().GetBrush("WhiteBrush"))]]
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center).Padding(0.f, 60.f, 0.f, 0.f)[
				SNew(STextBlock).Font(FCoreStyle::GetDefaultFontStyle("Bold", 13)).ShadowOffset(FVector2D(1., 1.)).ShadowColorAndOpacity(FLinearColor::Black)
				.Text_Lambda([this] { return FText::FromString(AimText); })];
		GetWorld()->GetGameViewport()->AddViewportWidgetContent(Aim.ToSharedRef(), 5);
		KeyWatch = GetWorld()->GetGameViewport()->OnInputKey().AddWeakLambda(this, [this](const FInputKeyEventArgs& Args) {
			if (Args.Key == EKeys::Escape && Args.Event != IE_Released) bEscRepeats = Args.Event == IE_Repeat;
		});
	}
	if (!JourneyQuery.IsEmpty()) Journey(Delta);
}

void UChicagoPlacesComponent::SendKey(const FKey& Key, EInputEvent Event, TCHAR Letter) {
	// With -nullrhi no frame is drawn, so the game view never learns its size, and a view of no size
	// drops every key. Give it one for this event only: a sized view would be drawn, with nothing to draw to.
	FSceneViewport* View = !FApp::CanEverRender() && GEngine && GEngine->GameViewport ? GEngine->GameViewport->GetGameViewport() : nullptr;
	if (View) View->UpdateViewportRHI(true, 1280, 720, EWindowMode::Windowed, PF_Unknown);
	FSlateApplication& Slate = FSlateApplication::Get();
	const int32 User = Slate.GetUserIndexForKeyboard();
	const FKeyEvent Sent(Key, FModifierKeysState(), User, Event == IE_Repeat, Letter, 0);
	if (Event == IE_Released) Slate.ProcessKeyUpEvent(Sent);
	else {
		if (Key.IsValid()) Slate.ProcessKeyDownEvent(Sent);
		if (Letter) Slate.ProcessKeyCharEvent(FCharacterEvent(Letter, FModifierKeysState(), User, Event == IE_Repeat));
	}
	if (View) View->UpdateViewportRHI(true, 0, 0, EWindowMode::Windowed, PF_Unknown);
}

/** The played check (words parted by _): real key events into Slate, one step a second and a half, a picture of each. */
void UChicagoPlacesComponent::Journey(float Delta) {
	// Restart loads the level again and this component with it: these three outlive that.
	static bool bRestarted = false;
	static int32 Failed = 0;
	static FVector Start;
	JourneyClock += Delta;
	if (JourneyClock < (JourneyStep ? 1.5f : 4.f)) return;
	JourneyClock = 0.f;
	FSlateApplication& Slate = FSlateApplication::Get();
	APlayerController* PC = Player();
	ACharacter* Walker = Cast<ACharacter>(GetOwner());
	if (!PC || !Walker) return;
	auto Key = [](const FKey& K, TCHAR Letter = 0) { SendKey(K, IE_Pressed, Letter); SendKey(K, IE_Released); };
	auto Say = [&](const TCHAR* What, bool bPassed) {
		Failed += !bPassed;
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES_TEST %s %s at %s"), bPassed ? TEXT("PASS") : TEXT("FAIL"), What, *Walker->GetActorLocation().ToString());
	};
	auto Picture = [](const TCHAR* Name) { FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir() / TEXT("ChicagoPlaces") / Name, true, false); };
	if (bRestarted) JourneyStep = FMath::Max(JourneyStep, 15);
	switch (JourneyStep++) {
	case 0:
		Slate.SetAllUserFocusToGameViewport();
		Start = JourneyFrom = Walker->GetActorLocation(); Key(EKeys::M, TEXT('m'));
		break;
	case 1:
		Say(TEXT("M opens the panel with an empty search box"), IsOpen() && Model->Query().IsEmpty() && Widget->SearchField()->HasKeyboardFocus());
		Picture(TEXT("1-map.png"));
		break;
	case 2:
		for (const TCHAR C : JourneyQuery) Key(C == TEXT(' ') ? EKeys::SpaceBar : C == TEXT('.') ? EKeys::Period : FKey(*FString(1, &C).ToUpper()), C);
		Key(EKeys::W);
		break;
	case 3:
		Say(TEXT("typing searches and does not walk"), Model->Query() == JourneyQuery && Model->Results().Num() > 0 && FVector::Dist2D(JourneyFrom, Walker->GetActorLocation()) < 5.);
		Picture(TEXT("2-search.png"));
		break;
	case 4: Key(EKeys::Enter); break;
	case 5:
		Say(TEXT("Enter opens the card"), Model->Selected() != INDEX_NONE && Widget.IsValid() && Widget->CardText().Num() > 3);
		if (Widget.IsValid()) for (const FString& Line : Widget->CardText()) UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES_CARD %s"), *Line);
		Picture(TEXT("3-card.png"));
		break;
	case 6: {
		const int32 Chosen = Model->Selected();
		Say(TEXT("the jump lands"), JumpTo(Chosen) && !IsOpen());
		break;
	}
	case 7:
		Say(TEXT("standing on the ground, walking mode"), Walker->GetCharacterMovement()->IsMovingOnGround());
		JourneyFrom = Walker->GetActorLocation();
		Picture(TEXT("4-there.png"));
		SendKey(EKeys::S, IE_Pressed);
		break;
	case 8:
		Say(TEXT("S walks again"), FVector::Dist2D(JourneyFrom, Walker->GetActorLocation()) > 50.);
		SendKey(EKeys::S, IE_Released);
		Key(EKeys::M, TEXT('m'));
		break;
	case 9: Key(EKeys::Escape); break;
	case 10:
		Say(TEXT("Esc closes the panel, and neither pauses nor quits"), !IsOpen() && !IsPaused() && !IsEngineExitRequested() && !PC->bShowMouseCursor);
		Key(EKeys::E, TEXT('e'));
		break;
	case 11:
		Say(TEXT("E opens a card for what is ahead"), IsOpen() && Model->Selected() != INDEX_NONE);
		if (IsOpen()) UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES_AHEAD %s"), Model->Selected() == INDEX_NONE ? TEXT("nothing") : *Model->Book()->Places[Model->Selected()].Name);
		Key(EKeys::Escape);
		break;
	case 12:
		Say(TEXT("one Esc goes back to walking"), !IsOpen() && !IsPaused());
		Key(EKeys::Escape);
		break;
	case 13:
		Say(TEXT("Esc with nothing open pauses, and does not quit"), IsPaused() && !IsEngineExitRequested());
		Say(TEXT("the owner's mouse was never taken"), !bMouseTaken);
		Picture(TEXT("5-pause.png"));
		break;
	case 14:
		// By keyboard: past Back to walking and Map and places, to Restart.
		bRestarted = true;
		Key(EKeys::Tab); Key(EKeys::Tab); Key(EKeys::Enter);
		break;
	case 15:
		Say(TEXT("Restart puts the walker back at the start, walking"), !IsPaused() && !IsOpen() && !UGameplayStatics::IsGamePaused(this)
			&& FVector::Dist2D(Start, Walker->GetActorLocation()) < 20. && Walker->GetCharacterMovement()->IsMovingOnGround());
		UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES_TEST_RESULT %s"), Failed ? TEXT("FAIL") : TEXT("PASS"));
		JourneyQuery.Reset();
		UKismetSystemLibrary::QuitGame(this, PC, EQuitPreference::Quit, false);
	}
}
