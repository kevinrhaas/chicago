#pragma once
// T-1475: the map and place panel in play. Owns the widget, who has the keyboard, and the jump.
#include "ChicagoMouse.h"
#include "ChicagoPlaces.h"
#include "Components/ActorComponent.h"
#include "InputCoreTypes.h"
#include "ChicagoPlacesComponent.generated.h"

class APawn;
class APlayerController;
class SChicagoPause;
class SChicagoPlaces;
class SWidget;
class UInputComponent;

UCLASS()
class CHICAGO4D_API UChicagoPlacesComponent : public UActorComponent {
	GENERATED_BODY()
public:
	UChicagoPlacesComponent();
	/** Give a player pawn the panel on M, a building's card on E, and the pause screen on the Quit action (Esc). */
	static UChicagoPlacesComponent* Install(APawn* Pawn, UInputComponent* Input);

	void Toggle();
	void Open();
	/** Take the panel away and hand the keyboard and mouse back to walking. */
	void Close();
	bool IsOpen() const { return Widget.IsValid(); }
	/** Open the card of the building the player is looking at. */
	void Inspect();
	void Pause();
	void Resume();
	bool IsPaused() const { return PauseScreen.IsValid(); }
	bool TookMouse() const { return bMouseTaken; }
	EChicagoMouse Mouse = ChicagoMouse::Whose();
	/** The building under the middle of the view, or none. */
	int32 LookedAt() const;
	/** Stand the player on open ground beside a place, facing it. Moves nothing when there is none.
	 *  It is a teleport, logged as one; movement mode and collision are never touched. */
	bool JumpTo(int32 Place);

	FChicagoPlacesModel& State() { return *Model; }
	TSharedPtr<SChicagoPlaces> Panel() const { return Widget; }

	/** For the checks: one key event through Slate, exactly as the platform would send it. */
	static void SendKey(const FKey& Key, EInputEvent Event, TCHAR Letter = 0);

	virtual void TickComponent(float Delta, ELevelTick Type, FActorComponentTickFunction* Function) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
private:
	void Load();
	void Restart();
	void Quit();
	/** Give the keyboard and pointer to a screen, or back to walking. */
	void HandOver(const TSharedPtr<SWidget>& Focus);
	void HandBack();
	void LeaveMouse();
	APlayerController* Player() const;
	FChicagoVisitor Where() const;
	/** Ground open to the sky at a point, with room for the capsule; the capsule's centre there. */
	TOptional<FVector> StandAt(const FVector2D& EastNorth) const;
	double BaseBelow() const;
	void Journey(float Delta);

	TSharedPtr<FChicagoPlacesModel> Model;
	TSharedPtr<SChicagoPlaces> Widget;
	TSharedPtr<SChicagoPause> PauseScreen;
	TSharedPtr<SWidget> Aim;	// the dot in the middle and the name of what it is on
	FString AimText;
	float AimClock = 0.f, AimHold = 0.f;
	// The Esc that closed a screen is often still down. Its repeats reach the game, which counts the
	// first of them as a new press; the view's own event still says it is a repeat.
	bool bEscRepeats = false;
	FDelegateHandle KeyWatch;
	bool bLoaded = false;
	// -ChicagoPlacesTest="words": one search, card, jump and return, played through the real keys.
	mutable int32 Refusals = 0;	// why a jump found nowhere to stand, for the log
	bool bMouseTaken = false;	// an unattended run took the pointer of whoever is at this Mac
	FString JourneyQuery;
	float JourneyClock = 0.f;
	int32 JourneyStep = 0;
	FVector JourneyFrom = FVector::ZeroVector;
};
