#pragma once
// T-1475: the place data, the search and the panel's state, with no widget and no world in
// them, so every rule here is tested without a window (ChicagoPlacesTests.cpp).
// The data is places/build_places.mjs's file: the web's own names, summaries, facts and
// sources. Nothing here words a grade or a gap for itself except through that file.
#include "CoreMinimal.h"

/** One claim about a place, with its own grade and its own sources. */
struct FChicagoFact {
	FString Label, Value, Grade;
	TArray<int32> Sources;	// into FChicagoPlaceBook::Sources
	int32 Reason = INDEX_NONE;	// into FChicagoPlaceBook::Reasons
	bool bNotDrawn = false;
};

/** A short line with its own grade: a status chip, something to look for, a notable fact. */
struct FChicagoLine { FString Text, Grade; };

struct FChicagoSource {
	FString Id;	// the record's key; never shown
	FString Title, Citation, Url, Archived, Kind;
};

struct FChicagoPlace {
	FString Id, Kind, Group, Name, Title, Sub, Search;
	FString Grade, GradeWhy, About, Address, Summary, SummaryFrom, Review;
	TArray<FString> Aka, Flags;
	TArray<FChicagoLine> Chips, LookFor, Notable;
	TArray<FChicagoFact> Facts;
	TArray<int32> Citations;
	TArray<TArray<FVector2D>> Rings;	// footprint outlines, east and north metres
	FVector2D At = FVector2D::ZeroVector;	// east and north metres
	double Bearing = 0.;
	bool bPlaced = false, bHasBearing = false, bRecord = false, bUnderReview = false;
	bool bOpenGround = false;	// a camp, a bridge, a parade ground: its outline is no wall
	/** What the card is headed with: the record's title, else the list's name. */
	const FString& Heading() const { return Title.IsEmpty() ? Name : Title; }
};

struct FChicagoStreet {
	FString Name;
	TArray<FVector2D> Points;
	FBox2D Box = FBox2D(ForceInit);
};

/** The town's ground as the web's map colours it: 0 is water, 1 to 19 land by height. */
struct FChicagoGround {
	FVector2D Origin = FVector2D::ZeroVector;	// south-west sample
	double Cell = 0.;
	int32 Cols = 0, Rows = 0;
	TArray<uint8> Shade;	// row 0 is the south edge
	FBox2D Bounds() const { return FBox2D(Origin, Origin + FVector2D((Cols - 1) * Cell, (Rows - 1) * Cell)); }
	bool IsWater(const FVector2D& P) const;
};

class FChicagoPlaceBook {
public:
	/** False, with the reason, for a file that is missing, malformed or cites a source it does not hold. */
	bool LoadFile(const FString& Path, FString& OutError);
	bool LoadJson(const FString& Json, FString& OutError);

	/** Places that hold every word of Query, nearest first, as the web's Go to lists them. */
	TArray<int32> Search(const FString& Query, const FVector2D& Visitor) const;
	int32 Find(const FString& Id) const;
	/** The structure whose footprint holds this point, else the nearest point of any kind within Reach. */
	int32 At(const FVector2D& Point, double Reach) const;
	/** Lower case with accents folded, as the web's search folds them (destinations.js `normal`). */
	static FString Fold(const FString& Text);

	FString Scene, Title, Date, StreetsNote;
	TArray<FChicagoPlace> Places;
	TArray<FChicagoSource> Sources;
	TArray<FString> Reasons;
	TMap<FString, FString> GradeLabels, GradeMeanings;
	TArray<FChicagoStreet> Streets;
	FChicagoGround Ground;
};

/** Where the player is, in the data's frame: east and north metres, compass degrees. */
struct FChicagoVisitor {
	FVector2D At = FVector2D::ZeroVector;
	double Bearing = 0.;
	static FChicagoVisitor FromWorld(const FVector& Location, double YawDegrees);
};

namespace ChicagoPlaces {
	/** The importers' frame: X = east * 100, Y = -north * 100. */
	inline FVector ToWorld(const FVector2D& EastNorth, double Z) { return FVector(EastNorth.X * 100., -EastNorth.Y * 100., Z); }
	double BearingTo(const FVector2D& From, const FVector2D& To);
	FString Cardinal(double Bearing);
	/** "340 ft NNE", the web's units and words; "here" within 4 m. */
	FString Distance(const FVector2D& From, const FVector2D& To);
	/** The scene a level shows, read from its own name: Slice1904, Year1893_downtown, Chicago1835_Preview. Empty when it names no year. */
	FString SceneForLevel(const FString& LevelName);
	/** The year to write on the screen: the scene's first four digits, as the web shortens it (1893 for 1893_downtown). */
	inline FString YearShown(const FString& LevelName) { return SceneForLevel(LevelName).Left(4); }
	/** Read the places of the year a level shows, and log which year that is and how many there are (web_slice/walk_slice_app.py holds the app to it). */
	bool LoadForLevel(const FString& LevelName, FChicagoPlaceBook& Book, FString& OutError);
	bool InRing(const TArray<FVector2D>& Ring, const FVector2D& P);

	/** Somewhere to stand for a place: outside every footprint, off the water, and where Probe
	 *  finds real ground with room for the player. Unset when there is none; nothing is forced. */
	TOptional<FVector> FindStand(const FChicagoPlaceBook& Book, int32 Place, const FVector2D& Visitor,
		TFunctionRef<TOptional<FVector>(const FVector2D&)> Probe);
}

/** What the card shows, in order, as plain lines. The widget draws exactly these. */
struct FChicagoCardLine {
	enum class EKind : uint8 { Title, Also, Kind, Address, Away, Chip, Grade, Flag, Review, Summary, Note, Heading, Fact, Reason, From, Source, Link };
	EKind Kind;
	FString Text, Grade, Url;
};

/** Which layer Esc closed. */
enum class EChicagoBack : uint8 { ClosedCard, ClosedPanel, Nothing };

/** The panel's whole state. The widgets hold none of their own, so nothing can go stale. */
class FChicagoPlacesModel {
public:
	void SetBook(TSharedPtr<const FChicagoPlaceBook> InBook, const FString& InError);
	void Open(const FChicagoVisitor& InVisitor);
	void Close();
	/** A new search closes the card: a card never stands beside results it did not come from. */
	void SetQuery(const FString& InQuery);
	void MoveHighlight(int32 By);
	bool SelectHighlighted();
	/** A place with no known position is listed and cannot be chosen, as on the web. */
	bool Select(int32 Place);
	/** Open on one place, from the town itself: Esc then goes straight back to walking. */
	void OpenAt(const FChicagoVisitor& InVisitor, int32 Place);
	/** Esc: the card first, then the panel. */
	EChicagoBack Back();
	void ShowReasons(bool bShow);
	void SetMessage(const FString& InMessage);

	TArray<FChicagoCardLine> Card() const;
	FString EmptyText() const;
	FString CountText() const;

	const FChicagoPlaceBook* Book() const { return Data.Get(); }
	const TArray<int32>& Results() const { return Found; }
	const FString& Query() const { return Text; }
	const FString& Error() const { return LoadError; }
	const FString& Message() const { return Status; }
	int32 Highlight() const { return Marked; }
	int32 Selected() const { return Chosen; }
	bool IsOpen() const { return bOpen; }
	bool ReasonsShown() const { return bReasons; }
	/** Goes up on every change, so a widget knows to redraw. */
	uint32 Revision() const { return Changes; }
	FChicagoVisitor Visitor;
private:
	void Refresh();
	TSharedPtr<const FChicagoPlaceBook> Data;
	TArray<int32> Found;
	FString Text, LoadError, Status;
	int32 Marked = INDEX_NONE, Chosen = INDEX_NONE;
	uint32 Changes = 0;
	bool bOpen = false, bReasons = false, bFromTown = false;
};
