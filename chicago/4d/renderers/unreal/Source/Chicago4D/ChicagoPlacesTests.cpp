// T-1475. Run without a picture, in a project whose Content/ChicagoData holds the built years:
//   UnrealEditor-Cmd <project>.uproject /Engine/Maps/Entry -game -nullrhi -RenderOffScreen
//     -unattended -nosound -ExecCmds="Automation RunTests Chicago4D; Quit"
#include "Misc/AutomationTest.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "ChicagoPlacesComponent.h"
#include "ChicagoWalker.h"
#include "SChicagoPlaces.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/PlayerInput.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/Paths.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/SViewport.h"

namespace {
constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;

FString DataFile(const TCHAR* Year) { return FPaths::ProjectContentDir() / TEXT("ChicagoData") / FString::Printf(TEXT("places_%s.json"), Year); }

/** A small year of our own, so a rule does not lean on what the research says today. */
const TCHAR* Small = TEXT(R"({"schema":"chicago4d-places/1","scene":"test","title":"Test town","date":"1835",
"grades":{"attested":{"label":"Attested","meaning":"A source says so."},"inferred":{"label":"Inferred","meaning":"Worked out."},"reconstructed":{"label":"Reconstructed","meaning":"No record."}},
"groups":[{"id":"homes","label":"Homes"},{"id":"viewpoints","label":"Viewpoints"}],
"sources":[{"id":"secret_key","title":"A Book","citation":"A Book, 1884, p. 5.","url":"https://example.org/a","archived":"","kind":"Printed later"}],
"reasons":["Because the lot is narrow."],
"places":[
{"id":"structure:a","kind":"structure","group":"homes","name":"Café House","title":"The Café House","sub":"House","search":"cafe house north","e":100,"n":100,"provenance":"record","grade":"attested","gradeWhy":"A Book names it.","about":"House","summary":"A summary only the first house has.","summaryFrom":"authored","facts":[{"l":"Storeys","v":"Two","g":"attested","s":[0],"n":0},{"l":"Roof","v":"Shingle","g":"reconstructed","s":[]},{"l":"Walls","v":"Log","g":"attested","s":[]}],"cites":[0],"rings":[[95,95,105,95,105,105,95,105]]},
{"id":"structure:b","kind":"structure","group":"homes","name":"Bare House","title":"","sub":"House","search":"bare house south","e":130,"n":100,"provenance":"record","grade":"reconstructed","about":"House","summary":"Put together.","summaryFrom":"composed","facts":[{"l":"Walls","v":"","g":"ungraded","s":[]}],"cites":[],"review":"","rings":[[125,95,135,95,135,105,125,105]]},
{"id":"anchor:c","kind":"anchor","group":"viewpoints","name":"The Bank","sub":"Viewpoint","search":"the bank north","e":10,"n":10,"yaw":90,"provenance":"none"},
{"id":"structure:d","kind":"structure","group":"homes","name":"Lost House","sub":"House","search":"lost house","provenance":"record","grade":"inferred","facts":[],"cites":[]}],
"map":{"ground":{"e":0,"n":0,"cell":50,"cols":4,"rows":4,"rle":[1,15,0,1]},"streets":{"era":null,"note":"No streets.","lines":[{"name":"Lake","pts":[0,50,150,50]}]}}})");

TSharedPtr<FChicagoPlacesModel> SmallModel() {
	TSharedPtr<FChicagoPlaceBook> Book = MakeShared<FChicagoPlaceBook>();
	FString Error;
	const bool bRead = Book->LoadJson(Small, Error);
	TSharedPtr<FChicagoPlacesModel> Model = MakeShared<FChicagoPlacesModel>();
	Model->SetBook(bRead ? Book : nullptr, Error);
	Model->Open(FChicagoVisitor());
	return Model;
}
FString CardOf(const FChicagoPlacesModel& Model) {
	FString All;
	for (const FChicagoCardLine& L : Model.Card()) All += L.Text + TEXT("\n");
	return All;
}
void Press(const FKey& Key, TCHAR Letter = 0, bool bRepeat = false) { UChicagoPlacesComponent::SendKey(Key, bRepeat ? IE_Repeat : IE_Pressed, Letter); }
void Release(const FKey& Key) { UChicagoPlacesComponent::SendKey(Key, IE_Released); }
void Type(const TCHAR* Text) { for (; *Text; ++Text) { const FKey K(*FString(1, Text).ToUpper()); Press(K, *Text); Release(K); } }
}

#define CHICAGO_TEST(Name, Path) IMPLEMENT_SIMPLE_AUTOMATION_TEST(Name, "Chicago4D.Places." Path, Flags) bool Name::RunTest(const FString&)

CHICAGO_TEST(FChicagoDataTest, "Data") {
	int32 Files = 0;
	for (const TCHAR* Year : {TEXT("1812"), TEXT("1835"), TEXT("1871"), TEXT("1893"), TEXT("1893_downtown"), TEXT("1904"), TEXT("1933")}) {
		if (!FPaths::FileExists(DataFile(Year))) continue;
		++Files;
		FChicagoPlaceBook Book;
		FString Error;
		const double From = FPlatformTime::Seconds();
		TestTrue(FString::Printf(TEXT("%s loads: %s"), Year, *Error), Book.LoadFile(DataFile(Year), Error));
		AddInfo(FString::Printf(TEXT("%s: %d places, %d sources, %d street lines, read in %.0f ms"), Year, Book.Places.Num(), Book.Sources.Num(), Book.Streets.Num(), (FPlatformTime::Seconds() - From) * 1000.));
		TestTrue(TEXT("its ground reads"), Book.Ground.Cols > 1);
		TSharedPtr<FChicagoPlaceBook> Shared = MakeShared<FChicagoPlaceBook>(Book);
		FChicagoPlacesModel Model;
		Model.SetBook(Shared, FString());
		Model.Open(FChicagoVisitor());
		for (int32 I = 0; I < Book.Places.Num(); ++I) {
			Model.Select(I);
			const FString Card = CardOf(Model);
			if (Book.Places[I].bUnderReview && !Card.Contains(TEXT("Under review"))) AddError(Book.Places[I].Name + TEXT(" hides its review status"));
			if (Book.Places[I].bRecord && !Card.Contains(TEXT("Sources ("))) AddError(Book.Places[I].Name + TEXT(" has no sources part"));
			if (Card.Contains(TEXT("Not graded.")) && !Book.Places[I].Grade.IsEmpty()) AddError(Book.Places[I].Name + TEXT(" loses its grade"));
			for (const FChicagoSource& S : Book.Sources) if (S.Id.Contains(TEXT("_")) && Card.Contains(S.Id)) AddError(Book.Places[I].Name + TEXT(" shows a source key"));
		}
	}
	TestTrue(TEXT("at least one real year was read"), Files > 0);
	FChicagoPlaceBook Book;
	FString Error;
	TestFalse(TEXT("a missing file is refused"), Book.LoadFile(DataFile(TEXT("1700")), Error));
	TestEqual(TEXT("and says so"), Error, FString(TEXT("This build carries no place data for this year.")));
	TestFalse(TEXT("a source that does not resolve is refused"), Book.LoadJson(FString(Small).Replace(TEXT("\"cites\":[0]"), TEXT("\"cites\":[7]")), Error));
	TestEqual(TEXT("with no half-read places"), Book.Places.Num(), 0);
	TestFalse(TEXT("a broken file is refused"), Book.LoadJson(TEXT("{"), Error));
	for (const auto& [Level, Year] : TMap<FString, FString>{{TEXT("Slice1904"), TEXT("1904")}, {TEXT("Slice1893_downtown"), TEXT("1893_downtown")},
		{TEXT("Year1904"), TEXT("1904")}, {TEXT("Year1893_downtown"), TEXT("1893_downtown")}, {TEXT("Chicago1835_Preview"), TEXT("1835")},
		{TEXT("Year2050"), TEXT("2050")}, {TEXT("Year20505"), TEXT("")}, {TEXT("Entry"), TEXT("")}, {TEXT(""), TEXT("")}}) {
		TestEqual(FString::Printf(TEXT("the year of level '%s'"), *Level), ChicagoPlaces::SceneForLevel(Level), Year);
	}
	TestEqual(TEXT("downtown shows its year as the web does"), ChicagoPlaces::YearShown(TEXT("Year1893_downtown")), FString(TEXT("1893")));
	for (const TCHAR* Year : {TEXT("1812"), TEXT("1835"), TEXT("1871"), TEXT("1893"), TEXT("1893_downtown"), TEXT("1904"), TEXT("1933")}) {
		FChicagoPlaceBook Whole;
		TestTrue(FString::Printf(TEXT("the whole-year level of %s finds its places"), Year), ChicagoPlaces::LoadForLevel(FString(TEXT("Year")) + Year, Whole, Error)
			&& Whole.Scene == Year && Whole.Places.Num() > 0);
	}
	FChicagoPlaceBook None;
	TestFalse(TEXT("a year this build does not carry shows no other year's places"), ChicagoPlaces::LoadForLevel(TEXT("Year2050"), None, Error));
	TestEqual(TEXT("and says so"), Error, FString(TEXT("This build carries no place data for this year.")));
	TestFalse(TEXT("nor does a level without a year"), ChicagoPlaces::LoadForLevel(TEXT("Entry"), None, Error));
	TestEqual(TEXT("which says that"), Error, FString(TEXT("This level names no year, so it has no places to show.")));
	TestEqual(TEXT("and neither has a place"), None.Places.Num(), 0);
	return true;
}

CHICAGO_TEST(FChicagoSearchTest, "Search") {
	TSharedPtr<FChicagoPlacesModel> M = SmallModel();
	TestEqual(TEXT("no words lists every place"), M->Results().Num(), 4);
	TestEqual(TEXT("nearest first, a place with no position last"), M->Results(), TArray<int32>({2, 0, 1, 3}));
	M->SetQuery(TEXT("  CAFÉ  north "));
	TestEqual(TEXT("accents, case and spaces fold"), M->Results(), TArray<int32>({0}));
	TestEqual(TEXT("the first is marked"), M->Highlight(), 0);
	TestTrue(TEXT("Enter chooses it"), M->SelectHighlighted() && M->Selected() == 0);
	M->SetQuery(TEXT("house"));
	TestEqual(TEXT("still nearest first"), M->Results(), TArray<int32>({0, 1, 3}));
	M->MoveHighlight(1); M->MoveHighlight(1); M->MoveHighlight(1);
	TestEqual(TEXT("the mark stops at the end"), M->Highlight(), 2);
	TestFalse(TEXT("a place with no known position cannot be chosen"), M->SelectHighlighted());
	TestEqual(TEXT("so it opens no card"), M->Card().Num(), 0);
	M->SetQuery(TEXT("zeppelin"));
	TestEqual(TEXT("nothing is found"), M->Results().Num(), 0);
	TestTrue(TEXT("and it says so"), M->EmptyText() == TEXT("No matching places. Try another name or kind."));
	TestFalse(TEXT("Enter on nothing chooses nothing"), M->SelectHighlighted());
	TestEqual(TEXT("and no card appears"), M->Card().Num(), 0);
	FChicagoPlacesModel None;
	None.SetBook(nullptr, TEXT("This build carries no place data for this year."));
	None.Open(FChicagoVisitor());
	None.SetQuery(TEXT("house"));
	TestEqual(TEXT("a year with no file says that instead"), None.EmptyText(), FString(TEXT("This build carries no place data for this year.")));
	TestEqual(TEXT("bearings are the compass's"), ChicagoPlaces::Distance(FVector2D(0, 0), FVector2D(100, 0)), FString(TEXT("328 ft E")));
	const FChicagoVisitor East = FChicagoVisitor::FromWorld(FVector(1000, -2000, 0), 0.);
	TestEqual(TEXT("world X is east, minus Y is north"), East.At, FVector2D(10., 20.));
	TestEqual(TEXT("yaw 0 looks east"), East.Bearing, 90.);
	TestEqual(TEXT("a click in a footprint finds it"), M->Book()->At(FVector2D(103, 97), 5.), 0);
	TestEqual(TEXT("a click by a viewpoint finds it"), M->Book()->At(FVector2D(12, 10), 5.), 2);
	TestEqual(TEXT("a click on nothing finds nothing"), M->Book()->At(FVector2D(60, 60), 5.), static_cast<int32>(INDEX_NONE));
	return true;
}

CHICAGO_TEST(FChicagoProvenanceTest, "Provenance") {
	TSharedPtr<FChicagoPlacesModel> M = SmallModel();
	M->Select(0);
	FString Card = CardOf(*M);
	TestTrue(TEXT("the grade and why"), Card.Contains(TEXT("Attested. A Book names it.")));
	TestTrue(TEXT("each fact's source"), Card.Contains(TEXT("From: A Book")));
	TestTrue(TEXT("a conjecture with no source says so"), Card.Contains(TEXT("Roof: Shingle\nNo source is named for this one.")));
	TestTrue(TEXT("an attested claim with none is called a fault"), Card.Contains(TEXT("Walls: Log\nNo source is named, though this grade needs one.")));
	TestTrue(TEXT("the whole citation"), Card.Contains(TEXT("A Book, 1884, p. 5. (Printed later)")));
	TestTrue(TEXT("no archive is said"), Card.Contains(TEXT("not archived")));
	TestFalse(TEXT("the source's key is never shown"), Card.Contains(TEXT("secret_key")));
	TestFalse(TEXT("reasons wait to be asked for"), Card.Contains(TEXT("the lot is narrow")));
	M->ShowReasons(true);
	TestTrue(TEXT("and come when asked"), CardOf(*M).Contains(TEXT("the lot is narrow")));
	M->Select(1);
	Card = CardOf(*M);
	TestTrue(TEXT("no citations is said"), Card.Contains(TEXT("No citations in this record — that is itself a finding.")));
	TestTrue(TEXT("review stays visible without a reason"), Card.Contains(TEXT("Under review")));
	TestTrue(TEXT("a composed summary is not passed off as written"), Card.Contains(TEXT("No summary has been written for this one.")));
	TestTrue(TEXT("a claim off the scale is shown as one"), Card.Contains(TEXT("Not graded (1 of 1)")));
	M->Select(2);
	Card = CardOf(*M);
	TestTrue(TEXT("a viewpoint claims nothing"), Card.Contains(TEXT("carries no grade or sources")) && !Card.Contains(TEXT("Reconstructed")));
	return true;
}

CHICAGO_TEST(FChicagoSelectionTest, "ChangedSelection") {
	TSharedPtr<FChicagoPlacesModel> M = SmallModel();
	TSharedRef<SChicagoPlaces> Panel = SNew(SChicagoPlaces).Model(M).OpenedBy(EKeys::M);
	const FString First = TEXT("A summary only the first house has.");
	M->Select(0); Panel->Sync();
	TestTrue(TEXT("the first card is drawn"), Panel->CardText().Contains(First));
	M->SetMessage(TEXT("Old message"));
	M->Select(1); Panel->Sync();
	TestFalse(TEXT("no line of it outlives a new choice"), Panel->CardText().Contains(First) || Panel->CardText().Contains(TEXT("The Café House")));
	TestEqual(TEXT("the card is the model's, line for line"), Panel->CardText().Num(), M->Card().Num());
	TestTrue(TEXT("nor does its message"), M->Message().IsEmpty());
	M->SetQuery(TEXT("bank")); Panel->Sync();
	TestEqual(TEXT("a new search closes the card"), Panel->CardText().Num(), 0);
	M->Select(0); Panel->Sync();
	TestTrue(TEXT("Esc closes the card first"), M->Back() == EChicagoBack::ClosedCard && M->IsOpen());
	TestTrue(TEXT("then the panel"), M->Back() == EChicagoBack::ClosedPanel && !M->IsOpen());
	TestTrue(TEXT("then nothing"), M->Back() == EChicagoBack::Nothing);
	M->OpenAt(FChicagoVisitor(), 0);
	TestTrue(TEXT("a card opened from the town goes straight back to it"), M->Selected() == 0 && M->Back() == EChicagoBack::ClosedPanel);
	M->Select(0); M->Open(FChicagoVisitor()); Panel->Sync();
	TestTrue(TEXT("a reopened panel starts clean"), M->Selected() == INDEX_NONE && M->Query().IsEmpty() && Panel->CardText().Num() == 0);
	TSharedPtr<FChicagoPlacesModel> Other = SmallModel();
	M->Select(0); M->SetBook(nullptr, TEXT("gone")); Panel->Sync();
	TestEqual(TEXT("another year's file clears it too"), Panel->CardText().Num(), 0);
	return true;
}

CHICAGO_TEST(FChicagoStandTest, "JumpGround") {
	TSharedPtr<FChicagoPlacesModel> M = SmallModel();
	const FChicagoPlaceBook& B = *M->Book();
	int32 Asked = 0;
	auto Flat = [&](const FVector2D& P) { ++Asked; return TOptional<FVector>(ChicagoPlaces::ToWorld(P, 0.)); };
	for (const FVector2D From : {FVector2D(0, 100), FVector2D(200, 100), FVector2D(100, 0)}) {
		const TOptional<FVector> S = ChicagoPlaces::FindStand(B, 0, From, Flat);
		TestTrue(TEXT("there is somewhere to stand"), S.IsSet());
		if (!S) continue;
		const FVector2D P(S->X / 100., -S->Y / 100.);
		for (const FChicagoPlace& Other : B.Places) for (const auto& Ring : Other.Rings) TestFalse(TEXT("outside every building"), ChicagoPlaces::InRing(Ring, P));
		TestTrue(TEXT("and near the place"), FVector2D::Distance(P, B.Places[0].At) < 34.);
	}
	TestTrue(TEXT("a viewpoint is stood on"), ChicagoPlaces::FindStand(B, 2, FVector2D::ZeroVector, Flat).GetValue().Equals(ChicagoPlaces::ToWorld(FVector2D(10, 10), 0.)));
	TestFalse(TEXT("no ground, no jump"), ChicagoPlaces::FindStand(B, 0, FVector2D::ZeroVector, [](const FVector2D&) { return TOptional<FVector>(); }).IsSet());
	Asked = 0;
	TestFalse(TEXT("no recorded position, no jump"), ChicagoPlaces::FindStand(B, 3, FVector2D::ZeroVector, Flat).IsSet());
	TestEqual(TEXT("and nothing is guessed"), Asked, 0);
	TestTrue(TEXT("the last ground sample is water"), B.Ground.IsWater(FVector2D(150, 150)) && !B.Ground.IsWater(FVector2D(100, 100)));
	return true;
}

CHICAGO_TEST(FChicagoSizesTest, "WindowSizes") {
	TSharedPtr<FChicagoPlacesModel> M = SmallModel();
	M->Select(0);
	struct FSize { double W, H; bool bNarrow; };
	for (const FSize S : {FSize{1920., 1080., false}, FSize{1280., 720., false}, FSize{960., 600., true}}) {
		TSharedRef<SChicagoPlaces> Panel = SNew(SChicagoPlaces).Model(M).OpenedBy(EKeys::M);
		Panel->Fit(FVector2D(S.W, S.H), 1.f);
		Panel->SlatePrepass(1.f);
		const FString At = FString::Printf(TEXT("%.0f by %.0f: "), S.W, S.H);
		TestEqual(At + TEXT("columns"), Panel->IsNarrow(), S.bNarrow);
		TestEqual(At + TEXT("the list gives way to the card only when narrow"), Panel->ListWidget()->GetVisibility() == EVisibility::Visible, !S.bNarrow);
		TestTrue(At + TEXT("the card shows"), Panel->CardWidget()->GetVisibility() == EVisibility::Visible);
		// Where each part really lands, by walking the arranged tree.
		TFunction<void(const FArrangedWidget&)> Walk;
		TMap<const SWidget*, FSlateRect> Found;
		Walk = [&](const FArrangedWidget& W) {
			Found.Add(&W.Widget.Get(), W.Geometry.GetLayoutBoundingRect());
			FArrangedChildren Kids(EVisibility::Visible);
			W.Widget->ArrangeChildren(W.Geometry, Kids);
			for (int32 I = 0; I < Kids.Num(); ++I) Walk(Kids[I]);
		};
		Walk(FArrangedWidget(Panel, FGeometry::MakeRoot(FVector2D(S.W, S.H), FSlateLayoutTransform())));
		const FSlateRect Screen(0.f, 0.f, S.W, S.H);
		TArray<TPair<const TCHAR*, const SWidget*>> Parts = {{TEXT("card"), Panel->CardWidget().Get()}, {TEXT("map"), &Panel->Map().Get()}, {TEXT("jump button"), Panel->JumpButton().Get()}};
		if (!S.bNarrow) Parts.Add({TEXT("search box"), Panel->SearchField().Get()});
		for (const auto& [Name, Widget] : Parts) {
			const FSlateRect* R = Found.Find(Widget);
			if (!TestNotNull(At + Name + TEXT(" is laid out"), R)) continue;
			AddInfo(FString::Printf(TEXT("%s%s %.0f,%.0f to %.0f,%.0f"), *At, Name, R->Left, R->Top, R->Right, R->Bottom));
			TestTrue(At + Name + TEXT(" is on the screen"), R->Left >= 0.f && R->Top >= 0.f && R->Right <= Screen.Right + 1.f && R->Bottom <= Screen.Bottom + 1.f);
			TestTrue(At + Name + TEXT(" has a size to use"), R->GetSize().X > 90.f && R->GetSize().Y > 18.f);
		}
		const FSlateRect* Card = Found.Find(Panel->CardWidget().Get());
		TestTrue(At + TEXT("the card is wide enough to read"), Card && Card->GetSize().X >= 300.f);
		// The map's two frames undo each other, and north is up.
		const FVector2D Size(400., 300.), P(37., -12.);
		TestTrue(TEXT("map positions round-trip"), Panel->Map()->ToWorld(Panel->Map()->ToLocal(P, Size), Size).Equals(P, 1e-6));
		M->Visitor.At = FVector2D(75, 75);
		TestTrue(TEXT("the player is in the close view"), FBox2D(FVector2D::ZeroVector, Size).IsInside(Panel->Map()->ToLocal(M->Visitor.At, Size)));
		Panel->Map()->ShowWhole(true);
		TestTrue(TEXT("the whole field fits"), FBox2D(FVector2D(-1, -1), Size + 1.).IsInside(Panel->Map()->ToLocal(FVector2D(0, 0), Size)) && FBox2D(FVector2D(-1, -1), Size + 1.).IsInside(Panel->Map()->ToLocal(FVector2D(150, 150), Size)));
		TestTrue(TEXT("north is up"), Panel->Map()->ToLocal(FVector2D(0, 10), Size).Y < Panel->Map()->ToLocal(FVector2D(0, 0), Size).Y);
	}
	return true;
}

CHICAGO_TEST(FChicagoMouseTest, "Mouse") {
	const TCHAR* Plain = TEXT("Slice1835 -RenderOffScreen -nosound");
	const TCHAR* One = TEXT("Slice1835 -PixelStreamingURL=ws://127.0.0.1:8932 -RenderOffScreen");
	const TCHAR* Two = TEXT("Slice1835 -PixelStreamingConnectionURL=ws://127.0.0.1:8932 -RenderOffScreen");
	TestTrue(TEXT("unattended is a test"), ChicagoMouse::Whose(Plain, true) == EChicagoMouse::Nobody);
	TestTrue(TEXT("unattended and streamed is played from the page"), ChicagoMouse::Whose(One, true) == EChicagoMouse::Browser);
	TestTrue(TEXT("and with Pixel Streaming 2's switch"), ChicagoMouse::Whose(Two, true) == EChicagoMouse::Browser);
	TestTrue(TEXT("neither is someone at the Mac"), ChicagoMouse::Whose(Plain, false) == EChicagoMouse::Here);
	TestTrue(TEXT("other streaming switches do not count"), ChicagoMouse::Whose(TEXT("-PixelStreamingEncoderCodec=H264"), true) == EChicagoMouse::Nobody);
	TestTrue(TEXT("this run is a test"), ChicagoMouse::Whose() == EChicagoMouse::Nobody);
	return true;
}

// ---- who has the keyboard: the real pawn, controller, viewport and Slate ------

struct FChicagoInputRun {
	FAutomationTestBase* Test = nullptr;
	TWeakObjectPtr<APlayerController> PC;
	TWeakObjectPtr<UChicagoPlacesComponent> Places;
	int32 Step = 0;
	double Next = 0.;
	FVector2D From = FVector2D::ZeroVector;
};
DEFINE_LATENT_AUTOMATION_COMMAND_ONE_PARAMETER(FChicagoInputSteps, TSharedPtr<FChicagoInputRun>, Run);
bool FChicagoInputSteps::Update() {
	FChicagoInputRun& R = *Run;
	if (!R.PC.IsValid() || !R.Places.IsValid()) { R.Test->AddError(TEXT("the player went away")); return true; }
	if (FPlatformTime::Seconds() < R.Next) return false;
	R.Next = FPlatformTime::Seconds() + 0.15;	// a few frames, so the game has read what was sent
	APawn* Pawn = R.PC->GetPawn();
	UChicagoPlacesComponent& P = *R.Places;
	auto Pushed = [&] { return !Pawn->GetLastMovementInputVector().IsNearlyZero(); };
	switch (R.Step++) {
	case 0:
		FSlateApplication::Get().SetAllUserFocusToGameViewport();
		Press(EKeys::W);
		return false;
	case 1:
		R.Test->TestTrue(TEXT("W walks before the panel opens"), R.PC->IsInputKeyDown(EKeys::W) && Pushed());
		// W is still held.
		Press(EKeys::M, TEXT('m'));
		return false;
	case 2:
		R.Test->TestTrue(TEXT("M opens the panel"), P.IsOpen());
		if (!P.IsOpen()) return true;
		R.Test->TestTrue(TEXT("search has the keyboard"), P.Panel()->SearchField()->HasKeyboardFocus());
		R.Test->TestTrue(TEXT("the m that opened it is not typed"), P.State().Query().IsEmpty());
		R.Test->TestFalse(TEXT("the held W is let go"), R.PC->IsInputKeyDown(EKeys::W) || Pushed());
		R.Test->TestTrue(TEXT("the pointer is free"), R.PC->bShowMouseCursor);
		Release(EKeys::W); Release(EKeys::M);
		Type(TEXT("wasd mr"));
		Press(EKeys::W, TEXT('w'));
		return false;
	case 3:
		R.Test->TestEqual(TEXT("letters go to the search, m and r with them"), P.State().Query(), FString(TEXT("wasd mrw")));
		R.Test->TestFalse(TEXT("and do not walk"), R.PC->IsInputKeyDown(EKeys::W) || R.PC->IsInputKeyDown(EKeys::A) || Pushed());
		R.Test->TestTrue(TEXT("nor close the panel or restart"), P.IsOpen());
		Release(EKeys::W);
		P.State().SetQuery(TEXT(""));
		P.Panel()->Sync();
		Press(EKeys::Enter);
		return false;
	case 4:
		R.Test->TestTrue(TEXT("Enter opens a card"), P.State().Selected() != INDEX_NONE);
		Press(EKeys::Escape);
		return false;
	case 5:
		R.Test->TestTrue(TEXT("Esc closes the card and keeps the panel"), P.IsOpen() && P.State().Selected() == INDEX_NONE);
		if (!P.IsOpen()) return true;
		R.Test->TestTrue(TEXT("search has the keyboard again"), P.Panel()->SearchField()->HasKeyboardFocus());
		Press(EKeys::Escape, 0, true);
		R.Test->TestTrue(TEXT("a held Esc goes no further"), P.IsOpen());
		Release(EKeys::Escape);
		Press(EKeys::Escape);
		return false;
	case 6:
		R.Test->TestFalse(TEXT("Esc closes the panel"), P.IsOpen());
		R.Test->TestFalse(TEXT("and the same key does not quit"), IsEngineExitRequested() || R.PC->IsInputKeyDown(EKeys::Escape));
		R.Test->TestFalse(TEXT("the pointer is the game's"), R.PC->bShowMouseCursor);
		Press(EKeys::Escape, 0, true);
		return false;
	case 7:
		R.Test->TestFalse(TEXT("nor pause or quit when it is still held"), IsEngineExitRequested() || P.IsPaused());
		Release(EKeys::Escape);
		R.Test->TestTrue(TEXT("the game view has the keyboard"), GEngine->GameViewport->GetGameViewportWidget()->HasAnyUserFocus().IsSet());
		Press(EKeys::S);
		return false;
	case 8:
		R.Test->TestTrue(TEXT("S walks again"), R.PC->IsInputKeyDown(EKeys::S) && Pushed());
		Release(EKeys::S);
		R.Test->TestTrue(TEXT("still an ordinary walker"), !CastChecked<ACharacter>(Pawn)->GetCharacterMovement()->IsFlying() && Pawn->GetActorEnableCollision());
		Press(EKeys::Escape);
		return false;
	case 9:
		R.Test->TestTrue(TEXT("Esc with nothing open pauses"), P.IsPaused() && UGameplayStatics::IsGamePaused(Pawn));
		R.Test->TestFalse(TEXT("and does not quit"), IsEngineExitRequested());
		if (!P.IsPaused()) return true;
		Press(EKeys::Escape, 0, true);
		R.Test->TestTrue(TEXT("a held Esc stays paused"), P.IsPaused());
		Release(EKeys::Escape);
		Press(EKeys::Escape);
		return false;
	case 10:
		R.Test->TestFalse(TEXT("Esc again goes on walking"), P.IsPaused() || UGameplayStatics::IsGamePaused(Pawn));
		Press(EKeys::Escape, 0, true);
		return false;
	case 11:
		R.Test->TestFalse(TEXT("and does not pause again while held"), P.IsPaused());
		Release(EKeys::Escape);
		R.From = FVector2D(Pawn->GetActorLocation());
		Press(EKeys::R, TEXT('r'));
		return false;
	case 12:
		R.Test->TestFalse(TEXT("R does nothing on foot"), P.IsOpen() || P.IsPaused());
		Release(EKeys::R);
		Press(EKeys::M, TEXT('m')); Release(EKeys::M);
		return false;
	case 13:
		// Taps so quick that press and release fall in one frame.
		R.Test->TestTrue(TEXT("a quick M opens"), P.IsOpen());
		Press(EKeys::Escape); Release(EKeys::Escape);
		return false;
	case 14:
		R.Test->TestFalse(TEXT("a quick Esc closes"), P.IsOpen() || P.IsPaused());
		Press(EKeys::Escape); Release(EKeys::Escape);
		return false;
	case 15:
		R.Test->TestTrue(TEXT("and the next one pauses"), P.IsPaused());
		R.Test->TestTrue(TEXT("a test does not look around"), R.PC->IsLookInputIgnored());
		// From here as a streamed run.
		P.Mouse = EChicagoMouse::Browser;
		R.PC->ResetIgnoreLookInput();
		P.Resume();
		return false;
	case 16:
		R.Test->TestTrue(TEXT("streamed: walking has the page's mouse"), GEngine->GameViewport->GetGameViewportWidget()->HasMouseCapture() && !R.PC->IsLookInputIgnored());
		Press(EKeys::M, TEXT('m')); Release(EKeys::M);
		return false;
	case 17:
		R.Test->TestTrue(TEXT("streamed: the map frees it"), P.IsOpen() && !GEngine->GameViewport->GetGameViewportWidget()->HasMouseCapture());
		Press(EKeys::Escape); Release(EKeys::Escape);
		return false;
	case 18:
		R.Test->TestTrue(TEXT("streamed: closing it gives it back"), !P.IsOpen() && GEngine->GameViewport->GetGameViewportWidget()->HasMouseCapture() && !R.PC->IsLookInputIgnored());
		R.Test->TestFalse(TEXT("neither kind of run takes the owner's mouse"), P.TookMouse());
		P.Mouse = ChicagoMouse::Whose();
		return true;
	}
	return true;
}

CHICAGO_TEST(FChicagoInputTest, "FocusAndInput") {
	UWorld* World = GEngine && GEngine->GameViewport ? GEngine->GameViewport->GetWorld() : nullptr;
	APlayerController* PC = World ? World->GetFirstPlayerController() : nullptr;
	UChicagoPlacesComponent* Places = PC && PC->GetPawn() ? PC->GetPawn()->FindComponentByClass<UChicagoPlacesComponent>() : nullptr;
	if (!TestNotNull(TEXT("run with -game: the player's pawn carries the panel"), Places)) return false;
	// With no window on the screen, macOS's text input says so each time the search box takes the keyboard.
	AddExpectedMessagePlain(TEXT("a context failed when its window couldn't be found"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
	// The level it runs in (Entry) names no year, so the check brings one.
	TSharedPtr<FChicagoPlaceBook> Book = MakeShared<FChicagoPlaceBook>();
	FString Error;
	if (!TestTrue(TEXT("1835's places are there"), Book->LoadFile(DataFile(TEXT("1835")), Error))) return false;
	Places->State().SetBook(Book, FString());
	TSharedPtr<FChicagoInputRun> Run = MakeShared<FChicagoInputRun>();
	Run->Test = this; Run->PC = PC; Run->Places = Places;
	ADD_LATENT_AUTOMATION_COMMAND(FChicagoInputSteps(Run));
	return true;
}
#endif
