#pragma once
// T-4699: the ground plants of a whole year. A year has tens of millions, far too many to keep in
// its level, so each 200 m tile has a packed file and only the plants near the visitor stand. The
// level holds one actor, tagged ChicagoPlants, with an empty instanced mesh for each shared shape.
// A level without that actor, or without files, is left alone.
#include "CoreMinimal.h"
#include "Containers/Queue.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Subsystems/WorldSubsystem.h"
#include "ChicagoPlants.generated.h"


/** The plants of one shape in one patch, ready to stand. */
struct FChicagoPlantRun {
	int32 Shape = 0;
	TArray<FTransform> At;	// centimetres, world space
	TArray<float> Tint;	// three to a plant; five where it shows on a ring: then to how many metres, and from how many
};

/** One tile's packed file. Every place in it is of the web's own deal; nothing is dealt here. */
class CHICAGO4D_API FChicagoPlantTile {
public:
	struct FShape { FString Id; float Wide[2], High[2], TintMost; uint32 How; bool Leans() const { return How & 1; } bool Rings() const { return How & 2; } };	// a flower head leans, whatever has a root stands upright; a far card shows on a ring of its own
	struct FPatch { uint32 At = 0, Bytes = 0, Plants = 0; };
	/** How far off each band of plants is still needed, metres: a flower goes long before a shrub. */
	TArray<float> Reach;
	TArray<FShape> Shapes;
	TArray<FPatch> Patches;	// band by band, then row by row from the south-west
	int32 East = 0, North = 0, Side = 0, CellM = 0;	// metres of the south-west corner, cells to a side, metres to a cell

	static TSharedPtr<FChicagoPlantTile> Read(TArray64<uint8>&& Bytes, FString& OutError);
	/** False when the patch does not hold what the file's own table says. */
	bool Unpack(int32 Patch, TArray<FChicagoPlantRun>& Out) const;
	int32 PatchOf(int32 Band, int32 X, int32 Y) const { return (Band * Side + Y) * Side + X; }
private:
	TArray64<uint8> Data;
};

UCLASS()
class CHICAGO4D_API UChicagoPlants : public UTickableWorldSubsystem {
	GENERATED_BODY()
public:
	virtual void OnWorldBeginPlay(UWorld& World) override;
	virtual void Deinitialize() override;
	virtual void Tick(float Delta) override;
	virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UChicagoPlants, STATGROUP_Tickables); }
	virtual bool DoesSupportWorldType(const EWorldType::Type Type) const override { return Type == EWorldType::Game || Type == EWorldType::PIE; }

	/** Nothing is being read, unpacked or stood up for where the visitor is now. */
	bool IsSettled() const { return bSearched && Coming == 0 && Ready.IsEmpty() && Wanted.IsEmpty(); }
	int32 Standing() const { return Stood; }
	/** Compare what stands within some metres of a point with the packed files. Returns what differs, or nothing. */
	FString Check(const FVector& Eye, float Metres) const;

private:
	struct FTile { TSharedPtr<FChicagoPlantTile> File; TArray<int32> Meshes; bool bAsked = false, bMissing = false; };
	struct FKey {
		FIntPoint Tile; int32 Patch;
		bool operator==(const FKey& O) const { return Tile == O.Tile && Patch == O.Patch; }
		friend uint32 GetTypeHash(const FKey& K) { return HashCombine(GetTypeHash(K.Tile), ::GetTypeHash(K.Patch)); }
	};
	struct FStanding { int32 Mesh; TArray<FPrimitiveInstanceId> Ids; };
	struct FUnpacked { FKey Key; TArray<FChicagoPlantRun> Runs; int32 Next = 0; bool bWhole = true; };
	struct FArrived { FIntPoint Tile; TSharedPtr<FChicagoPlantTile> File; FString Error; };

	void Search(UWorld& World);
	void Look(const FVector2D& Eye);
	FTile& Ask(const FIntPoint& Tile);
	void Leave(const FKey& Key);

	UPROPERTY(Transient) TArray<TObjectPtr<UInstancedStaticMeshComponent>> Meshes;
	TMap<FString, int32> MeshOf;
	TMap<FIntPoint, FTile> Tiles;
	TMap<FKey, TArray<FStanding>> Here;
	TSet<FKey> Asked;	// being unpacked, or waiting to be stood up
	TArray<FKey> Wanted;	// nearest last
	TArray<FKey> Going;	// out of reach, still to be taken away
	TArray<TSharedPtr<FUnpacked>> Ready;
	TSharedPtr<TQueue<TSharedPtr<FUnpacked>, EQueueMode::Mpsc>> Unpacked;
	TSharedPtr<TQueue<FArrived, EQueueMode::Mpsc>> Arrived;
	FString Year;
	FVector2D Looked = FVector2D(1e9, 1e9);
	float FarthestM = 0.f;
	float CheckM = 0.f;	// -ChicagoPlantsCheck=<metres>: compare with the files whenever the plants have settled
	int32 Coming = 0, Stood = 0;
	bool bSearched = false, bToldSettled = false;
};
