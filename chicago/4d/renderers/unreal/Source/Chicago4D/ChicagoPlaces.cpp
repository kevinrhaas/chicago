#include "ChicagoPlaces.h"
#include "Algo/AllOf.h"
#include "Algo/Count.h"
#include "Dom/JsonObject.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

using FJson = TSharedPtr<FJsonObject>;

namespace {
FString Str(const FJson& O, const TCHAR* Key) { FString V; O->TryGetStringField(Key, V); return V; }
double Num(const FJson& O, const TCHAR* Key, double Default = 0.) { double V = Default; O->TryGetNumberField(Key, V); return V; }
const TArray<TSharedPtr<FJsonValue>>& List(const FJson& O, const TCHAR* Key) {
	static const TArray<TSharedPtr<FJsonValue>> None;
	const TArray<TSharedPtr<FJsonValue>>* V = nullptr;
	return O->TryGetArrayField(Key, V) ? *V : None;
}
TArray<FString> Strings(const FJson& O, const TCHAR* Key) {
	TArray<FString> Out;
	for (const auto& V : List(O, Key)) Out.Add(V->AsString());
	return Out;
}
TArray<FChicagoLine> Lines(const FJson& O, const TCHAR* Key) {
	TArray<FChicagoLine> Out;
	for (const auto& V : List(O, Key)) Out.Add({Str(V->AsObject(), TEXT("v")), Str(V->AsObject(), TEXT("g"))});
	return Out;
}
/** [e, n, e, n, …] */
TArray<FVector2D> Points(const TArray<TSharedPtr<FJsonValue>>& Flat) {
	TArray<FVector2D> Out;
	Out.Reserve(Flat.Num() / 2);
	for (int32 I = 0; I + 1 < Flat.Num(); I += 2) Out.Emplace(Flat[I]->AsNumber(), Flat[I + 1]->AsNumber());
	return Out;
}
/** Source indices, or false when one names a source the file does not hold. */
bool SourceIndices(const FJson& O, const TCHAR* Key, int32 Count, TArray<int32>& Out) {
	for (const auto& V : List(O, Key)) {
		const int32 At = static_cast<int32>(V->AsNumber());
		if (At < 0 || At >= Count) return false;
		Out.Add(At);
	}
	return true;
}
double SegmentDistance(const FVector2D& P, const FVector2D& A, const FVector2D& B) {
	const FVector2D AB = B - A;
	const double T = AB.IsNearlyZero() ? 0. : FMath::Clamp(FVector2D::DotProduct(P - A, AB) / AB.SizeSquared(), 0., 1.);
	return FVector2D::Distance(P, A + AB * T);
}
FString Plural(int32 N, const TCHAR* One) { return FString::Printf(TEXT("%d %s%s"), N, One, N == 1 ? TEXT("") : TEXT("s")); }
}

bool FChicagoGround::IsWater(const FVector2D& P) const {
	if (Cell <= 0.) return false;
	const int32 X = FMath::RoundToInt32((P.X - Origin.X) / Cell), Y = FMath::RoundToInt32((P.Y - Origin.Y) / Cell);
	return X >= 0 && Y >= 0 && X < Cols && Y < Rows && Shade[Y * Cols + X] == 0;
}

bool FChicagoPlaceBook::LoadFile(const FString& Path, FString& OutError) {
	FString Json;
	if (!FFileHelper::LoadFileToString(Json, *Path)) {
		OutError = TEXT("This build carries no place data for this year.");
		return false;
	}
	return LoadJson(Json, OutError);
}

bool FChicagoPlaceBook::LoadJson(const FString& Json, FString& OutError) {
	*this = FChicagoPlaceBook();
	OutError = TEXT("This build's place data cannot be read.");
	FJson Root;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Root) || !Root.IsValid()) return false;
	if (Str(Root, TEXT("schema")) != TEXT("chicago4d-places/1")) return false;
	Scene = Str(Root, TEXT("scene")); Title = Str(Root, TEXT("title")); Date = Str(Root, TEXT("date"));
	Reasons = Strings(Root, TEXT("reasons"));

	const FJson* Grades = nullptr;
	if (Root->TryGetObjectField(TEXT("grades"), Grades)) {
		for (const auto& Pair : (*Grades)->Values) {
			const FJson G = Pair.Value->AsObject();
			const FString Key(*Pair.Key);
			GradeLabels.Add(Key, Str(G, TEXT("label")));
			GradeMeanings.Add(Key, Str(G, TEXT("meaning")));
		}
	}
	for (const auto& V : List(Root, TEXT("sources"))) {
		const FJson S = V->AsObject();
		Sources.Add({Str(S, TEXT("id")), Str(S, TEXT("title")), Str(S, TEXT("citation")), Str(S, TEXT("url")), Str(S, TEXT("archived")), Str(S, TEXT("kind"))});
	}
	for (const auto& V : List(Root, TEXT("places"))) {
		const FJson O = V->AsObject();
		FChicagoPlace& P = Places.AddDefaulted_GetRef();
		P.Id = Str(O, TEXT("id")); P.Kind = Str(O, TEXT("kind")); P.Group = Str(O, TEXT("group"));
		P.Name = Str(O, TEXT("name")); P.Title = Str(O, TEXT("title")); P.Sub = Str(O, TEXT("sub")); P.Search = Str(O, TEXT("search"));
		P.Grade = Str(O, TEXT("grade")); P.GradeWhy = Str(O, TEXT("gradeWhy")); P.About = Str(O, TEXT("about"));
		P.Address = Str(O, TEXT("address")); P.Summary = Str(O, TEXT("summary")); P.SummaryFrom = Str(O, TEXT("summaryFrom"));
		P.Aka = Strings(O, TEXT("aka")); P.Flags = Strings(O, TEXT("flags"));
		P.Chips = Lines(O, TEXT("chips")); P.LookFor = Lines(O, TEXT("lookFor")); P.Notable = Lines(O, TEXT("notable"));
		P.bRecord = Str(O, TEXT("provenance")) == TEXT("record");
		P.bUnderReview = O->TryGetStringField(TEXT("review"), P.Review);
		P.bPlaced = O->TryGetNumberField(TEXT("e"), P.At.X) && O->TryGetNumberField(TEXT("n"), P.At.Y);
		O->TryGetBoolField(TEXT("open"), P.bOpenGround);
		P.bHasBearing = O->TryGetNumberField(TEXT("yaw"), P.Bearing);
		for (const auto& Ring : List(O, TEXT("rings"))) P.Rings.Add(Points(Ring->AsArray()));
		bool bCited = SourceIndices(O, TEXT("cites"), Sources.Num(), P.Citations);
		for (const auto& F : List(O, TEXT("facts"))) {
			const FJson Row = F->AsObject();
			FChicagoFact& Fact = P.Facts.AddDefaulted_GetRef();
			Fact.Label = Str(Row, TEXT("l")); Fact.Value = Str(Row, TEXT("v")); Fact.Grade = Str(Row, TEXT("g"));
			Fact.Reason = static_cast<int32>(Num(Row, TEXT("n"), INDEX_NONE));
			Row->TryGetBoolField(TEXT("absent"), Fact.bNotDrawn);
			bCited &= SourceIndices(Row, TEXT("s"), Sources.Num(), Fact.Sources) && (Fact.Reason == INDEX_NONE || Reasons.IsValidIndex(Fact.Reason));
		}
		if (P.Id.IsEmpty() || P.Name.IsEmpty() || !bCited) {
			OutError = FString::Printf(TEXT("This build's place data is damaged at %s."), P.Name.IsEmpty() ? TEXT("an unnamed place") : *P.Name);
			Places.Reset();
			return false;
		}
	}
	const FJson* Map = nullptr;
	const FJson* Part = nullptr;
	if (Root->TryGetObjectField(TEXT("map"), Map)) {
		if ((*Map)->TryGetObjectField(TEXT("ground"), Part)) {
			Ground.Origin = FVector2D(Num(*Part, TEXT("e")), Num(*Part, TEXT("n")));
			Ground.Cell = Num(*Part, TEXT("cell"));
			Ground.Cols = static_cast<int32>(Num(*Part, TEXT("cols"))); Ground.Rows = static_cast<int32>(Num(*Part, TEXT("rows")));
			const auto& Runs = List(*Part, TEXT("rle"));
			for (int32 I = 0; I + 1 < Runs.Num(); I += 2) {
				const int32 Count = FMath::Clamp(static_cast<int32>(Runs[I + 1]->AsNumber()), 0, 1 << 24);
				const int32 From = Ground.Shade.AddUninitialized(Count);
				FMemory::Memset(Ground.Shade.GetData() + From, static_cast<uint8>(Runs[I]->AsNumber()), Count);
			}
			if (Ground.Cols < 2 || Ground.Rows < 2 || Ground.Shade.Num() != Ground.Cols * Ground.Rows) Ground = FChicagoGround();
		}
		if ((*Map)->TryGetObjectField(TEXT("streets"), Part)) {
			StreetsNote = Str(*Part, TEXT("note"));
			for (const auto& V : List(*Part, TEXT("lines"))) {
				const FJson S = V->AsObject();
				FChicagoStreet& Street = Streets.AddDefaulted_GetRef();
				Street.Name = Str(S, TEXT("name"));
				Street.Points = Points(List(S, TEXT("pts")));
				Street.Box = FBox2D(Street.Points);
			}
		}
	}
	OutError.Reset();
	return true;
}

FString FChicagoPlaceBook::Fold(const FString& Text) {
	// The Latin letters the data uses, in Unicode order from U+00C0; '\0' keeps the character.
	static const char Latin1[] = "aaaaaa\0ceeeeiiii\0nooooo\0\0uuuuy\0\0aaaaaa\0ceeeeiiii\0nooooo\0\0uuuuy\0y";
	static const char ExtendedA[] = "aaaaaaccccccccdd\0\0eeeeeeeeeegggggggghh\0\0iiiiiiiii\0\0\0jjkk\0llllll\0\0\0\0nnnnnn\0\0\0oooooo\0\0rrrrrrsssssssstttt\0\0uuuuuuuuuuuuwwyyyzzzzzz\0";
	static_assert(sizeof(Latin1) == 0x40 + 1 && sizeof(ExtendedA) == 0x80 + 1, "one entry a letter");
	FString Out;
	Out.Reserve(Text.Len());
	for (const TCHAR C : Text.ToLower()) {
		if (C >= 0x300 && C <= 0x36F) continue;	// a combining accent
		const char Plain = C >= 0xC0 && C <= 0xFF ? Latin1[C - 0xC0] : C >= 0x100 && C <= 0x17F ? ExtendedA[C - 0x100] : '\0';
		Out.AppendChar(Plain ? static_cast<TCHAR>(Plain) : C);
	}
	return Out;
}

TArray<int32> FChicagoPlaceBook::Search(const FString& Query, const FVector2D& Visitor) const {
	TArray<FString> Words;
	Fold(Query).ParseIntoArrayWS(Words);
	TArray<int32> Out;
	for (int32 I = 0; I < Places.Num(); ++I) {
		if (Algo::AllOf(Words, [&](const FString& W) { return Places[I].Search.Contains(W, ESearchCase::CaseSensitive); })) Out.Add(I);
	}
	auto Away = [&](const FChicagoPlace& P) { return P.bPlaced ? FVector2D::DistSquared(P.At, Visitor) : TNumericLimits<double>::Max(); };
	Out.StableSort([&](int32 A, int32 B) {
		const FChicagoPlace& X = Places[A]; const FChicagoPlace& Y = Places[B];
		if (Away(X) != Away(Y)) return Away(X) < Away(Y);
		return X.Name.Compare(Y.Name, ESearchCase::IgnoreCase) < 0;
	});
	return Out;
}

int32 FChicagoPlaceBook::Find(const FString& Id) const {
	return Places.IndexOfByPredicate([&](const FChicagoPlace& P) { return P.Id == Id; });
}

int32 FChicagoPlaceBook::At(const FVector2D& Point, double Reach) const {
	int32 Best = INDEX_NONE;
	double Smallest = TNumericLimits<double>::Max();
	// The smallest footprint that holds the point: a house, not the yard around it.
	for (int32 I = 0; I < Places.Num(); ++I) {
		for (const TArray<FVector2D>& Ring : Places[I].Rings) {
			const double Area = FBox2D(Ring).GetArea();
			if (Area < Smallest && ChicagoPlaces::InRing(Ring, Point)) { Smallest = Area; Best = I; }
		}
	}
	if (Best != INDEX_NONE) return Best;
	double Nearest = Reach;
	for (int32 I = 0; I < Places.Num(); ++I) {
		const double D = Places[I].bPlaced ? FVector2D::Distance(Places[I].At, Point) : Reach;
		if (D < Nearest) { Nearest = D; Best = I; }
	}
	return Best;
}

FChicagoVisitor FChicagoVisitor::FromWorld(const FVector& Location, double YawDegrees) {
	FChicagoVisitor V;
	V.At = FVector2D(Location.X / 100., -Location.Y / 100.);
	V.Bearing = FRotator::ClampAxis(YawDegrees + 90.);	// yaw 0 looks along +X, east
	return V;
}

double ChicagoPlaces::BearingTo(const FVector2D& From, const FVector2D& To) {
	return FRotator::ClampAxis(FMath::RadiansToDegrees(FMath::Atan2(To.X - From.X, To.Y - From.Y)));
}

FString ChicagoPlaces::Cardinal(double Bearing) {
	static const TCHAR* Names[] = {TEXT("N"), TEXT("NNE"), TEXT("NE"), TEXT("ENE"), TEXT("E"), TEXT("ESE"), TEXT("SE"), TEXT("SSE"),
		TEXT("S"), TEXT("SSW"), TEXT("SW"), TEXT("WSW"), TEXT("W"), TEXT("WNW"), TEXT("NW"), TEXT("NNW")};
	return Names[FMath::RoundToInt32(FRotator::ClampAxis(Bearing) / 22.5) % 16];
}

FString ChicagoPlaces::Distance(const FVector2D& From, const FVector2D& To) {
	const double Metres = FVector2D::Distance(From, To);
	if (Metres < 4.) return TEXT("here");
	const FString Way = Cardinal(BearingTo(From, To));
	return Metres >= 1609.344 ? FString::Printf(TEXT("%.1f mi %s"), Metres / 1609.344, *Way)
		: FString::Printf(TEXT("%d ft %s"), FMath::RoundToInt32(Metres * 3.28084), *Way);
}

FString ChicagoPlaces::SceneForLevel(const FString& LevelName) {
	const auto Digit = [&LevelName](int32 I) { return LevelName.IsValidIndex(I) && FChar::IsDigit(LevelName[I]); };
	for (int32 I = 0; I < LevelName.Len(); ++I) {
		if (!Digit(I)) continue;
		int32 End = I;
		while (Digit(End)) ++End;
		if (End - I != 4) { I = End; continue; }
		// A scene's own second word is in small letters (1893_downtown); a level's is not (Chicago1835_Preview).
		const FString Rest = LevelName.Mid(End);
		const bool bOfScene = Rest.Len() > 1 && Rest[0] == TEXT('_') && Rest.Equals(Rest.ToLower(), ESearchCase::CaseSensitive);
		return LevelName.Mid(I, 4) + (bOfScene ? Rest : FString());
	}
	return FString();
}

bool ChicagoPlaces::LoadForLevel(const FString& LevelName, FChicagoPlaceBook& Book, FString& OutError) {
	const FString Scene = SceneForLevel(LevelName);
	bool bRead = false;
	if (Scene.IsEmpty()) OutError = TEXT("This level names no year, so it has no places to show.");
	else bRead = Book.LoadFile(FPaths::ProjectContentDir() / TEXT("ChicagoData") / FString::Printf(TEXT("places_%s.json"), *Scene), OutError);
	UE_LOG(LogTemp, Display, TEXT("CHICAGO_PLACES level=%s scene=%s shown=%s places=%d sources=%d %s"), *LevelName, *Scene, *YearShown(LevelName),
		Book.Places.Num(), Book.Sources.Num(), *OutError);
	return bRead;
}

bool ChicagoPlaces::InRing(const TArray<FVector2D>& Ring, const FVector2D& P) {
	bool bIn = false;
	for (int32 I = 0, J = Ring.Num() - 1; I < Ring.Num(); J = I++) {
		const FVector2D& A = Ring[I]; const FVector2D& B = Ring[J];
		if ((A.Y > P.Y) != (B.Y > P.Y) && P.X < (B.X - A.X) * (P.Y - A.Y) / (B.Y - A.Y) + A.X) bIn = !bIn;
	}
	return bIn;
}

TOptional<FVector> ChicagoPlaces::FindStand(const FChicagoPlaceBook& Book, int32 Place, const FVector2D& Visitor,
	TFunctionRef<TOptional<FVector>(const FVector2D&)> Probe) {
	if (!Book.Places.IsValidIndex(Place) || !Book.Places[Place].bPlaced) return {};
	const FChicagoPlace& P = Book.Places[Place];
	constexpr double Clear = 0.6;	// more than the walker's 0.34 m radius
	double Inner = 0.;
	if (!P.bOpenGround) for (const TArray<FVector2D>& Ring : P.Rings) for (const FVector2D& C : Ring) Inner = FMath::Max(Inner, FVector2D::Distance(C, P.At));

	// Only footprints that could reach a candidate.
	constexpr double Widest = 24.;
	TArray<const TArray<FVector2D>*> Near;
	for (const FChicagoPlace& Other : Book.Places) for (const TArray<FVector2D>& Ring : Other.Rings) {
		if (!Other.bOpenGround && FBox2D(Ring).ExpandBy(Clear).Intersect(FBox2D(P.At, P.At).ExpandBy(Inner + Widest))) Near.Add(&Ring);
	}
	auto Open = [&](const FVector2D& At) {
		if (Book.Ground.IsWater(At)) return false;
		for (const TArray<FVector2D>* Ring : Near) {
			if (InRing(*Ring, At)) return false;
			for (int32 I = 0, J = Ring->Num() - 1; I < Ring->Num(); J = I++) if (SegmentDistance(At, (*Ring)[J], (*Ring)[I]) < Clear) return false;
		}
		return true;
	};
	auto Try = [&](const FVector2D& At) { return Open(At) ? Probe(At) : TOptional<FVector>(); };
	if (Inner == 0.) if (TOptional<FVector> Here = Try(P.At)) return Here;
	// Rings outward, starting on the side the player is on.
	const double From = BearingTo(P.At, Visitor);
	for (double Out = Inner > 0. ? 3. : 1.; Out <= Widest; Out += 1.5) {
		for (int32 K = 0; K < 16; ++K) {
			const double Turn = ((K + 1) / 2) * 22.5 * (K % 2 ? 1. : -1.);
			const double A = FMath::DegreesToRadians(From + Turn);
			if (TOptional<FVector> Stand = Try(P.At + FVector2D(FMath::Sin(A), FMath::Cos(A)) * (Inner + Out))) return Stand;
		}
	}
	return {};
}

void FChicagoPlacesModel::SetBook(TSharedPtr<const FChicagoPlaceBook> InBook, const FString& InError) {
	Data = InBook; LoadError = InError;
	Text.Reset(); Status.Reset(); Chosen = INDEX_NONE;
	Refresh();
}
void FChicagoPlacesModel::Open(const FChicagoVisitor& InVisitor) {
	Visitor = InVisitor; bOpen = true; bFromTown = false;
	Text.Reset(); Status.Reset(); Chosen = INDEX_NONE;
	Refresh();
}
void FChicagoPlacesModel::OpenAt(const FChicagoVisitor& InVisitor, int32 Place) {
	Open(InVisitor);
	bFromTown = Select(Place);
}
void FChicagoPlacesModel::Close() { bOpen = false; Chosen = INDEX_NONE; Status.Reset(); ++Changes; }
void FChicagoPlacesModel::Refresh() {
	Found = Data ? Data->Search(Text, Visitor.At) : TArray<int32>();
	Marked = Text.TrimStartAndEnd().IsEmpty() || Found.IsEmpty() ? INDEX_NONE : 0;
	++Changes;
}
void FChicagoPlacesModel::SetQuery(const FString& InQuery) {
	if (InQuery == Text) return;
	Text = InQuery; bFromTown = false; Chosen = INDEX_NONE; Status.Reset();
	Refresh();
}
void FChicagoPlacesModel::MoveHighlight(int32 By) {
	if (Found.IsEmpty()) return;
	Marked = Marked == INDEX_NONE ? (By > 0 ? 0 : Found.Num() - 1) : FMath::Clamp(Marked + By, 0, Found.Num() - 1);
	++Changes;
}
bool FChicagoPlacesModel::SelectHighlighted() {
	if (Found.IsEmpty()) return false;
	return Select(Found[Found.IsValidIndex(Marked) ? Marked : 0]);
}
bool FChicagoPlacesModel::Select(int32 Place) {
	if (Data && Data->Places.IsValidIndex(Place) && !Data->Places[Place].bPlaced) return false;
	Chosen = Data && Data->Places.IsValidIndex(Place) ? Place : INDEX_NONE;
	Status.Reset();
	const int32 Row = Found.Find(Chosen);
	if (Row != INDEX_NONE) Marked = Row;
	++Changes;
	return Chosen != INDEX_NONE;
}
EChicagoBack FChicagoPlacesModel::Back() {
	if (!bOpen) return EChicagoBack::Nothing;
	if (Chosen != INDEX_NONE && !bFromTown) { Chosen = INDEX_NONE; Status.Reset(); ++Changes; return EChicagoBack::ClosedCard; }
	Close();
	return EChicagoBack::ClosedPanel;
}
void FChicagoPlacesModel::ShowReasons(bool bShow) { bReasons = bShow; ++Changes; }
void FChicagoPlacesModel::SetMessage(const FString& InMessage) { Status = InMessage; ++Changes; }

FString FChicagoPlacesModel::EmptyText() const {
	if (!LoadError.IsEmpty()) return LoadError;
	return Found.IsEmpty() ? FString(TEXT("No matching places. Try another name or kind.")) : FString();	// welcome.js
}
FString FChicagoPlacesModel::CountText() const {
	if (!Data) return FString();
	return Found.Num() == Data->Places.Num() ? Plural(Found.Num(), TEXT("place")) : FString::Printf(TEXT("%d of %d"), Found.Num(), Data->Places.Num());
}

TArray<FChicagoCardLine> FChicagoPlacesModel::Card() const {
	using E = FChicagoCardLine::EKind;
	TArray<FChicagoCardLine> Out;
	if (!Data || !Data->Places.IsValidIndex(Chosen)) return Out;
	const FChicagoPlaceBook& B = *Data;
	const FChicagoPlace& P = B.Places[Chosen];
	auto Add = [&](E Kind, const FString& Line, const FString& Grade = FString(), const FString& Url = FString()) {
		if (!Line.IsEmpty()) Out.Add({Kind, Line, Grade, Url});
	};
	Add(E::Title, P.Heading());
	if (P.Aka.Num()) Add(E::Also, TEXT("also ") + FString::Join(P.Aka, TEXT(" · ")));
	Add(E::Kind, P.bRecord ? P.About : P.Sub);
	Add(E::Address, P.Address);
	const FString Way = ChicagoPlaces::Distance(Visitor.At, P.At);
	Add(E::Away, Way == TEXT("here") ? TEXT("You are here") : Way + TEXT(" of you"));
	if (!P.bRecord) {
		// The web gives these rows no grade either (goto.js): say so, never leave a blank.
		Add(E::Note, P.Kind == TEXT("anchor") ? TEXT("A viewpoint is where the camera is put. It is not a claim about the town and carries no grade or sources.")
			: P.Kind == TEXT("intersection") ? TEXT("A corner is where two recorded streets meet. It carries no grade or sources of its own.")
			: TEXT("No grade or sources are published for this place yet."));
		return Out;
	}
	auto Graded = [&](E Kind, const TArray<FChicagoLine>& From) {
		for (const FChicagoLine& L : From) {
			const FString* Word = B.GradeLabels.Find(L.Grade);
			Add(Kind, Word ? FString::Printf(TEXT("%s (%s)"), *L.Text, **Word) : L.Text, L.Grade);
		}
	};
	Graded(E::Chip, P.Chips);
	const FString* Label = B.GradeLabels.Find(P.Grade);
	Add(E::Grade, FString::Printf(TEXT("%s. %s"), Label ? **Label : TEXT("Not graded"), *P.GradeWhy).TrimEnd(), P.Grade);
	Add(E::Summary, P.Summary);
	if (P.SummaryFrom == TEXT("composed")) Add(E::Note, TEXT("No summary has been written for this one. This is put together from its record."));
	if (P.LookFor.Num()) { Add(E::Heading, TEXT("Look for")); Graded(E::Fact, P.LookFor); }
	if (P.Notable.Num()) { Add(E::Heading, TEXT("Notable facts")); Graded(E::Fact, P.Notable); }
	for (const FString& Flag : P.Flags) Add(E::Flag, Flag);
	if (P.bUnderReview) Add(E::Review, P.Review.IsEmpty() ? TEXT("Under review") : TEXT("Under review. ") + P.Review);

	const TCHAR* Order[] = {TEXT("attested"), TEXT("inferred"), TEXT("reconstructed"), TEXT("ungraded")};
	for (const TCHAR* Grade : Order) {
		const int32 Count = Algo::CountIf(P.Facts, [&](const FChicagoFact& F) { return F.Grade == Grade; });
		if (!Count) continue;
		const FString* Name = B.GradeLabels.Find(Grade);
		const FString* Meaning = B.GradeMeanings.Find(Grade);
		Add(E::Heading, FString::Printf(TEXT("%s (%d of %d)"), Name ? **Name : TEXT("Not graded"), Count, P.Facts.Num()), Grade);
		Add(E::Note, Meaning ? *Meaning : TEXT("These are off the three-step scale, which is a fault in the record."));
		for (const FChicagoFact& F : P.Facts) {
			if (F.Grade != Grade) continue;
			Add(E::Fact, F.Value.IsEmpty() ? F.Label : F.Label + TEXT(": ") + F.Value, Grade);
			if (F.bNotDrawn) Add(E::Note, TEXT("Not drawn in the web version's 3-D town."));	// its mark; this model was not checked for it
			if (bReasons && B.Reasons.IsValidIndex(F.Reason)) Add(E::Reason, B.Reasons[F.Reason]);
			TArray<FString> From;
			for (const int32 S : F.Sources) From.AddUnique(B.Sources[S].Title);
			Add(E::From, From.Num() ? TEXT("From: ") + FString::Join(From, TEXT(" · "))
				: F.Grade == TEXT("attested") ? TEXT("No source is named, though this grade needs one. That is a fault in our record.")
				: TEXT("No source is named for this one."));
		}
	}
	Add(E::Heading, FString::Printf(TEXT("Sources (%d)"), P.Citations.Num()));
	if (P.Citations.IsEmpty()) Add(E::Note, TEXT("No citations in this record — that is itself a finding."));
	for (const int32 C : P.Citations) {
		const FChicagoSource& S = B.Sources[C];
		Add(E::Source, S.Kind.IsEmpty() ? S.Citation : FString::Printf(TEXT("%s (%s)"), *S.Citation, *S.Kind));
		if (!S.Url.IsEmpty()) Add(E::Link, TEXT("Open the source"), FString(), S.Url);
		if (!S.Archived.IsEmpty()) Add(E::Link, TEXT("Open the archived copy"), FString(), S.Archived);
		else if (!S.Url.IsEmpty()) Add(E::Note, TEXT("not archived"));
	}
	return Out;
}
