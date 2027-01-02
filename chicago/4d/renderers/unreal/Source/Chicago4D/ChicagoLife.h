#pragma once
// The people of a year, as the web has them on its day: who they are, what they wear, where they stand
// and which way they walk (web_slice/life_export.mjs, life_year.py). The level holds one actor, tagged
// ChicagoLife, whose empty components name each dress with its movements; one packed file holds the
// people. A level without that actor, or without the file, is left alone.
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "ChicagoLife.generated.h"

class UAnimSequenceTransformProviderData;
class UAnimSequenceTransformProviderDataInstance;
class UInstancedSkinnedMeshComponent;
class USkeletalMesh;

/** One person of the packed list (web_slice/life_year.py has its form). */
struct CHICAGO4D_API FChicagoPerson {
	enum EPlays : int32 { Stand, Talk, Walk };
	/** Where somebody is at a moment, in the town's metres, and what they are about there. */
	struct FAt { double E = 0, N = 0, Up = 0, Heading = 0; bool bMoves = false; int64 Leg = 0; double Since = 0; };

	FString Id;
	int32 Dress = 0, Plays = Stand;
	bool bWalks = false;
	float E = 0, N = 0, Up = 0, Heading = 0, Height = 1, Start = 0;
	TArray<float> Own;	// their own colours, as the surfaces read them (web_slice/people_assets.py)
	FVector2f From = FVector2f::ZeroVector, To = FVector2f::ZeroVector;
	float Pace = 1, RestTo = 0, RestFrom = 0, TurnS = 1, Right = 1, Round = 1, StartS = 0;
	TArray<FVector2f> Ground;	// metres from From, and the height there

	/** The web's own round: to and fro along one line, a rest at each end, and a turn in the last moment of the rest. */
	FAt Where(double Clock) const;
	/** The dress stands facing Unreal's +Y, and the web's headings run clockwise from north, which is -Y. */
	static FTransform Place(const FAt& At, float Height) { return FTransform(FRotator(0, At.Heading - 180, 0), FVector(At.E, -At.N, At.Up) * 100, FVector(Height)); }
};

/** The packed list. */
struct CHICAGO4D_API FChicagoPeople {
	struct FDress { FString Name; float WalkMS = 1.25f; };
	TArray<FDress> Dresses;
	TArray<FChicagoPerson> People;
	int32 Numbers = 0;
	static bool Read(const TArray<uint8>& Bytes, FChicagoPeople& Out, FString& OutError);
};

UCLASS()
class CHICAGO4D_API UChicagoLife : public UTickableWorldSubsystem {
	GENERATED_BODY()
public:
	virtual void Deinitialize() override;
	virtual void Tick(float Delta) override;
	virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UChicagoLife, STATGROUP_Tickables); }
	virtual bool DoesSupportWorldType(const EWorldType::Type Type) const override { return Type == EWorldType::Game || Type == EWorldType::PIE; }

	/** What is drawn of a person, read back from the component that draws them. */
	struct FShown {
		FTransform At, Was;	// Was: where the engine takes them to have been one picture ago, which is what smears or sharpens them
		int32 Sequence = INDEX_NONE;
		double Position = 0;
		bool bNear = false;	// with a shadow
		int32 Level = 0;	// of detail, 0 the nearest: the only one their component draws
		TArray<float> Own;
	};
	/** False when they are not drawn, or are drawn more than once. */
	bool Shown(int32 Person, FShown& Out) const;
	const FChicagoPeople& List() const { return Here; }
	UAnimSequenceTransformProviderData* Movements(int32 Dress) const { return Kinds.IsValidIndex(Dress) ? Kinds[Dress].Movements : nullptr; }
	USkeletalMesh* Mesh(int32 Dress) const { return Kinds.IsValidIndex(Dress) ? Kinds[Dress].Mesh : nullptr; }
	/** How many copies the components hold in all: one for each person. */
	int32 Copies() const;
	double Clock() const { return Now; }
	bool IsUp() const { return bUp; }
	/** Milliseconds of the game thread the last Tick took. */
	double CostMs() const { return Cost; }

private:
	struct FKind { USkeletalMesh* Mesh = nullptr; UAnimSequenceTransformProviderData* Movements = nullptr; };
	/** Everybody in one dress, at one level of detail, with shadows or without. The component draws that level and no other: left to choose by itself, the engine
	    draws a copy that is alone in its component, or in its square of 41 m, in every level whose distances that square touches, one over the other. */
	struct FGroup {
		UInstancedSkinnedMeshComponent* Draws = nullptr;
		UAnimSequenceTransformProviderDataInstance* Plays = nullptr;
		TArray<int32> Free;	// tracks that somebody has left
		bool bMoved = false;
	};
	struct FState {
		int32 Group = INDEX_NONE, Track = INDEX_NONE;
		FPrimitiveInstanceId Copy;
		FTransform Last;
		double Moved = -1;	// the clock when they were last put somewhere
		int64 Leg = MIN_int64;	// the part of their round whose movement is playing
		bool bMoves = false;
		bool bGoing = false;	// the engine was last told that they came from somewhere else
	};
	struct FPlay { int32 Sequence = 0; double Position = 0, Rate = 1; };

	void Search(UWorld& World);
	void StandUp();
	void TakeAway();
	void Draw(FGroup& G, int32 Index);
	/** The group somebody belongs to at this many centimetres. Who is in one stays a little longer than somebody new would. */
	int32 GroupAt(int32 Dress, double Off, int32 Was) const;
	void SetGone();
	FPlay PlayOf(const FChicagoPerson& P, const FChicagoPerson::FAt& At) const;
	void Play(const FChicagoPerson& P, FState& S, const FChicagoPerson::FAt& At, float Blend);
	void Enter(int32 Person, int32 Group, const FChicagoPerson::FAt& At);
	void Leave(FState& S);
	void Update(const FVector& Eye, bool bAll, float Delta);

	UPROPERTY(Transient) TObjectPtr<AActor> Home;	// ours, so that no level's coming or going takes anybody along
	UPROPERTY(Transient) TArray<TObjectPtr<UObject>> Kept;
	FChicagoPeople Here;
	TArray<FKind> Kinds;
	static constexpr int32 Levels = 3;
	TArray<FGroup> Groups;	// for a dress, each level without shadows and with them
	TArray<FState> States;
	double Now = 0, Cost = 0;
	float FixedWas = -1;
	FBox Town = FBox(ForceInit);	// all the ways and places
	bool bSearched = false, bUp = false;
};
