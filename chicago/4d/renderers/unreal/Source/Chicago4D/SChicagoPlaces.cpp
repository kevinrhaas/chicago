#include "SChicagoPlaces.h"
#include "Engine/Texture2D.h"
#include "HAL/PlatformProcess.h"
#include "Rendering/DrawElements.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SCheckBox.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SHyperlink.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SDPIScaler.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Views/SListView.h"
#include "Widgets/Views/STableRow.h"

namespace {
const FLinearColor Ink = FLinearColor::FromSRGBColor(FColor(0xF4, 0xEB, 0xD0));
const FLinearColor Quiet = FLinearColor::FromSRGBColor(FColor(0xC4, 0xBA, 0xA0));
const FLinearColor Amber = FLinearColor::FromSRGBColor(FColor(0xF4, 0xB5, 0x4F));
const FLinearColor Panel = FLinearColor::FromSRGBColor(FColor(0x1E, 0x1C, 0x17));
const FLinearColor Outside = FLinearColor::FromSRGBColor(FColor(0x3B, 0x3A, 0x30));
constexpr float NarrowBelow = 1100.f;
constexpr double CloseUp = 1.25;	// pixels to the metre: map-view.js NEAR_K

FSlateFontInfo Font(int32 Size, const TCHAR* Face = TEXT("Regular")) { return FCoreStyle::GetDefaultFontStyle(Face, Size); }
const FSlateBrush* White() { return FCoreStyle::Get().GetBrush("WhiteBrush"); }
/** The web's dark-theme grade inks (confidence.js GRADE_COLORS). */
FLinearColor GradeInk(const FString& Grade) {
	return Grade == TEXT("attested") ? FLinearColor::FromSRGBColor(FColor(0xE2, 0xC2, 0x5A))
		: Grade == TEXT("inferred") ? FLinearColor::FromSRGBColor(FColor(0xD3, 0xD9, 0xE0))
		: Grade == TEXT("reconstructed") ? FLinearColor::FromSRGBColor(FColor(0xD2, 0x92, 0x62)) : Quiet;
}
TSharedRef<SWidget> Words(const FString& Text, int32 Size, const FLinearColor& Color, const TCHAR* Face = TEXT("Regular")) {
	return SNew(STextBlock).Text(FText::FromString(Text)).Font(Font(Size, Face)).ColorAndOpacity(Color).AutoWrapText(true);
}
TSharedRef<SButton> Button(const FString& Label, FOnClicked Clicked) {
	return SNew(SButton).OnClicked(Clicked).ContentPadding(FMargin(10.f, 5.f))[
		SNew(STextBlock).Text(FText::FromString(Label)).Font(Font(11, TEXT("Bold")))];
}
}

// ---- the map ----------------------------------------------------------------

void SChicagoMap::Construct(const FArguments& InArgs) {
	Model = InArgs._Model;
	SetClipping(EWidgetClipping::ClipToBounds);
	Rebuild();
}

void SChicagoMap::Rebuild() {
	GroundTexture.Reset();
	const FChicagoPlaceBook* Book = Model->Book();
	if (!Book || !Book->Ground.Cols) return;
	const FChicagoGround& G = Book->Ground;
	UTexture2D* Texture = UTexture2D::CreateTransient(G.Cols, G.Rows, PF_B8G8R8A8);
	if (!Texture) return;
	Texture->SRGB = true;
	Texture->Filter = TF_Bilinear;
	FTexture2DMipMap& Mip = Texture->GetPlatformData()->Mips[0];
	FColor* Pixels = static_cast<FColor*>(Mip.BulkData.Lock(LOCK_READ_WRITE));
	for (int32 Y = 0; Y < G.Rows; ++Y) for (int32 X = 0; X < G.Cols; ++X) {
		const int32 Shade = G.Shade[(G.Rows - 1 - Y) * G.Cols + X];	// the picture's top is north
		// navigation.js groundRGB
		Pixels[Y * G.Cols + X] = Shade == 0 ? FColor(45, 79, 91)
			: FColor(105 + Shade - 1, 101 + Shade - 1, 70 + FMath::RoundToInt32((Shade - 1) * 0.45f));
	}
	Mip.BulkData.Unlock();
	Texture->UpdateResource();
	GroundTexture.Reset(Texture);
	GroundBrush = FSlateBrush();
	GroundBrush.SetResourceObject(Texture);
	GroundBrush.ImageSize = FVector2f(G.Cols, G.Rows);
	GroundBrush.DrawAs = ESlateBrushDrawType::Image;
}

double SChicagoMap::Frame(const FVector2D& Size, FVector2D& Centre) const {
	Centre = Model->Visitor.At;
	const FChicagoPlaceBook* Book = Model->Book();
	if (!Book || !Book->Ground.Cols) return CloseUp;
	const FBox2D Field = Book->Ground.Bounds();
	if (bWhole) {
		Centre = Field.GetCenter();
		return FMath::Min(Size.X / Field.GetSize().X, Size.Y / Field.GetSize().Y);
	}
	// map-view.js nearView: round the player, stopping at the edge of the mapped ground.
	for (int32 A = 0; A < 2; ++A) {
		const double Half = Size[A] / CloseUp / 2.;
		Centre[A] = Half * 2. >= Field.GetSize()[A] ? Field.GetCenter()[A] : FMath::Clamp(Centre[A], Field.Min[A] + Half, Field.Max[A] - Half);
	}
	return CloseUp;
}
FVector2D SChicagoMap::ToLocal(const FVector2D& P, const FVector2D& Size) const {
	FVector2D Centre;
	const double K = Frame(Size, Centre);
	return FVector2D((P.X - Centre.X) * K + Size.X / 2., (Centre.Y - P.Y) * K + Size.Y / 2.);
}
FVector2D SChicagoMap::ToWorld(const FVector2D& L, const FVector2D& Size) const {
	FVector2D Centre;
	const double K = Frame(Size, Centre);
	return FVector2D((L.X - Size.X / 2.) / K + Centre.X, Centre.Y - (L.Y - Size.Y / 2.) / K);
}
void SChicagoMap::Reveal(int32 Place) {
	const FChicagoPlaceBook* Book = Model->Book();
	if (bWhole || !Book || !Book->Places.IsValidIndex(Place) || !Book->Places[Place].bPlaced) return;
	FVector2D Size = GetCachedGeometry().GetLocalSize();
	if (Size.X < 1. || Size.Y < 1.) Size = ComputeDesiredSize(1.f);
	const FVector2D At = ToLocal(Book->Places[Place].At, Size);
	bWhole = At.X < 0. || At.Y < 0. || At.X > Size.X || At.Y > Size.Y;
}

int32 SChicagoMap::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Clip, FSlateWindowElementList& Out,
	int32 Layer, const FWidgetStyle& Style, bool bParentEnabled) const {
	const FVector2D Size = Geometry.GetLocalSize();
	const FPaintGeometry Whole = Geometry.ToPaintGeometry();
	FSlateDrawElement::MakeBox(Out, Layer, Whole, White(), ESlateDrawEffect::None, Outside);
	const FChicagoPlaceBook* Book = Model->Book();
	if (!Book || Size.X < 1. || Size.Y < 1.) return Layer;
	FVector2D Centre;
	const double K = Frame(Size, Centre);
	const FBox2D View(ToWorld(FVector2D(0., Size.Y), Size), ToWorld(FVector2D(Size.X, 0.), Size));
	auto Line = [&](const TArray<FVector2D>& Points, bool bClose, const FLinearColor& Color, float Width, int32 At) {
		TArray<FVector2D> Local;
		Local.Reserve(Points.Num() + 1);
		for (const FVector2D& P : Points) Local.Add(ToLocal(P, Size));
		if (bClose && Local.Num()) { const FVector2D First = Local[0]; Local.Add(First); }
		FSlateDrawElement::MakeLines(Out, At, Whole, Local, ESlateDrawEffect::None, Color, true, Width);
	};
	if (GroundTexture.IsValid()) {
		// Each sample is the centre of its texel, so the picture runs half a cell past the samples.
		const FBox2D Field = Book->Ground.Bounds().ExpandBy(Book->Ground.Cell / 2.);
		const FVector2D TopLeft = ToLocal(FVector2D(Field.Min.X, Field.Max.Y), Size);
		FSlateDrawElement::MakeBox(Out, Layer + 1, Geometry.ToPaintGeometry(Field.GetSize() * K, FSlateLayoutTransform(TopLeft)), &GroundBrush);
	}
	const FLinearColor Road = FLinearColor::FromSRGBColor(FColor(77, 61, 36, 200));
	for (const FChicagoStreet& S : Book->Streets) {
		// Unnamed back streets only close up: thousands of hairlines on the whole field say nothing.
		if ((S.Name.IsEmpty() && K < 0.25) || !S.Box.Intersect(View)) continue;
		Line(S.Points, false, Road, FMath::Clamp(static_cast<float>(K * 3.), 1.f, 5.f), Layer + 2);
	}
	const FLinearColor Wall = Ink.CopyWithNewOpacity(0.85f);
	for (int32 I = 0; I < Book->Places.Num(); ++I) {
		for (const TArray<FVector2D>& Ring : Book->Places[I].Rings) {
			if (I != Model->Selected() && FBox2D(Ring).Intersect(View)) Line(Ring, true, Wall, 1.f, Layer + 3);
		}
	}
	const FSlateFontInfo Small = Font(10, TEXT("Bold"));
	auto Name = [&](const FVector2D& At, const FString& Text, const FLinearColor& Color, int32 On) {
		const FSlateLayoutTransform Shift(1.f, FVector2D(At.X, At.Y));
		FSlateDrawElement::MakeText(Out, On, Geometry.ToPaintGeometry(Size, Shift.Concatenate(FSlateLayoutTransform(FVector2D(1., 1.)))), Text, Small, ESlateDrawEffect::None, FLinearColor::Black);
		FSlateDrawElement::MakeText(Out, On + 1, Geometry.ToPaintGeometry(Size, Shift), Text, Small, ESlateDrawEffect::None, Color);
	};
	if (K > 0.4) {
		// One label a street, on its longest piece in view.
		TSet<FString> Labelled;
		for (const FChicagoStreet& S : Book->Streets) {
			if (S.Name.IsEmpty() || Labelled.Num() >= 24 || Labelled.Contains(S.Name) || !S.Box.Intersect(View)) continue;
			const FVector2D Mid = S.Points[S.Points.Num() / 2] * 0.5 + S.Points[(S.Points.Num() - 1) / 2] * 0.5;
			if (!View.IsInside(Mid)) continue;
			Labelled.Add(S.Name);
			Name(ToLocal(Mid, Size) + FVector2D(4., -14.), S.Name, Ink, Layer + 4);
		}
	}
	// What the search found, as dots, once there is a search.
	if (!Model->Query().TrimStartAndEnd().IsEmpty()) {
		for (const int32 I : Model->Results()) {
			const FChicagoPlace& P = Book->Places[I];
			if (!P.bPlaced || !View.IsInside(P.At)) continue;
			FSlateDrawElement::MakeBox(Out, Layer + 6, Geometry.ToPaintGeometry(FVector2D(7., 7.), FSlateLayoutTransform(ToLocal(P.At, Size) - FVector2D(3.5, 3.5))),
				White(), ESlateDrawEffect::None, Amber);
		}
	}
	if (Book->Places.IsValidIndex(Model->Selected())) {
		const FChicagoPlace& P = Book->Places[Model->Selected()];
		for (const TArray<FVector2D>& Ring : P.Rings) Line(Ring, true, Amber, 3.f, Layer + 7);
		if (P.bPlaced) {
			const FVector2D At = ToLocal(P.At, Size);
			TArray<FVector2D> Circle;
			for (int32 I = 0; I <= 24; ++I) Circle.Add(At + FVector2D(FMath::Cos(I * UE_TWO_PI / 24.), FMath::Sin(I * UE_TWO_PI / 24.)) * 12.);
			FSlateDrawElement::MakeLines(Out, Layer + 7, Whole, Circle, ESlateDrawEffect::None, Amber, true, 2.5f);
			Name(At + FVector2D(16., -7.), P.Heading(), Amber, Layer + 8);
		}
	}
	// The player: an arrow head that points the way they face, with "You" beside it.
	const FVector2D Me = ToLocal(Model->Visitor.At, Size);
	const double A = FMath::DegreesToRadians(Model->Visitor.Bearing);
	const FVector2D Ahead(FMath::Sin(A), -FMath::Cos(A)), Side(-Ahead.Y, Ahead.X);
	const TArray<FVector2D> Arrow = {Me + Ahead * 13., Me - Ahead * 8. + Side * 8., Me - Ahead * 3., Me - Ahead * 8. - Side * 8., Me + Ahead * 13.};
	FSlateDrawElement::MakeLines(Out, Layer + 10, Whole, Arrow, ESlateDrawEffect::None, FLinearColor::Black, true, 6.f);
	FSlateDrawElement::MakeLines(Out, Layer + 11, Whole, Arrow, ESlateDrawEffect::None, FLinearColor::White, true, 3.f);
	Name(Me + FVector2D(14., 4.), TEXT("You"), FLinearColor::White, Layer + 11);
	return Layer + 12;
}

FReply SChicagoMap::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) {
	if (Event.GetEffectingButton() != EKeys::LeftMouseButton || !Model->Book()) return FReply::Handled();
	const FVector2D Size = Geometry.GetLocalSize();
	FVector2D Centre;
	const double K = Frame(Size, Centre);
	const int32 Hit = Model->Book()->At(ToWorld(FVector2D(Geometry.AbsoluteToLocal(Event.GetScreenSpacePosition())), Size), FMath::Max(4., 12. / K));
	if (Hit != INDEX_NONE) Model->Select(Hit);
	return FReply::Handled();
}

// ---- the panel --------------------------------------------------------------

void SChicagoPlaces::Construct(const FArguments& InArgs) {
	Model = InArgs._Model; OnClosed = InArgs._OnClosed; OnJump = InArgs._OnJump; OpenedBy = InArgs._OpenedBy;
	SAssignNew(MapWidget, SChicagoMap).Model(Model);

	SAssignNew(ListPane, SVerticalBox)
	+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 0.f, 0.f, 6.f)[
		SAssignNew(Search, SEditableTextBox).Font(Font(15)).HintText(FText::FromString(TEXT("A place, a street, a name…")))
		.SelectAllTextWhenFocused(false).ClearKeyboardFocusOnCommit(false).RevertTextOnEscape(false)
		.OnTextChanged_Lambda([this](const FText& T) { if (!bSyncing) Model->SetQuery(T.ToString()); })
		// The key that opened the panel also sends its letter, which would arrive here.
		.OnKeyCharHandler_Lambda([this](const FGeometry&, const FCharacterEvent&) { return bOpenerHeld ? FReply::Handled() : FReply::Unhandled(); })]
	+ SVerticalBox::Slot().AutoHeight().Padding(2.f, 0.f, 0.f, 6.f)[
		SNew(STextBlock).Font(Font(11)).ColorAndOpacity(Quiet).AutoWrapText(true)
		.Text_Lambda([this] { const FString Empty = Model->EmptyText(); return FText::FromString(Empty.IsEmpty() ? Model->CountText() : Empty); })]
	+ SVerticalBox::Slot().FillHeight(1.f)[
		SAssignNew(List, SListView<TSharedPtr<int32>>).ListItemsSource(&Rows).SelectionMode(ESelectionMode::Single).IsFocusable(false)
		.OnGenerateRow(this, &SChicagoPlaces::MakeRow)
		.OnMouseButtonClick_Lambda([this](TSharedPtr<int32> Item) { if (Item) Model->Select(*Item); })];

	SAssignNew(CardPane, SBorder).BorderImage(White()).BorderBackgroundColor(Panel).Padding(14.f)[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().FillHeight(1.f)[SAssignNew(CardBox, SScrollBox)]
		+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 8.f, 0.f, 0.f)[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[Button(TEXT("Back to the list (Esc)"), FOnClicked::CreateSP(this, &SChicagoPlaces::StepBack))]
			+ SHorizontalBox::Slot().FillWidth(1.f)[SNew(SBox)]
			+ SHorizontalBox::Slot().AutoWidth()[SAssignNew(Jump, SBox)[
				Button(TEXT("Jump there, no walking"), FOnClicked::CreateLambda([this] { OnJump.ExecuteIfBound(Model->Selected()); return FReply::Handled(); }))]]]
		+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 6.f, 0.f, 0.f)[
			SNew(STextBlock).Font(Font(11)).ColorAndOpacity(Amber).AutoWrapText(true)
			.Text_Lambda([this] { return FText::FromString(Model->Message()); })
			.Visibility_Lambda([this] { return Model->Message().IsEmpty() ? EVisibility::Collapsed : EVisibility::Visible; })]];

	auto Listed = [this] { return bNarrow && Model->Selected() != INDEX_NONE ? EVisibility::Collapsed : EVisibility::Visible; };
	auto Carded = [this] { return Model->Selected() == INDEX_NONE ? EVisibility::Collapsed : EVisibility::Visible; };
	ListPane->SetVisibility(TAttribute<EVisibility>::CreateLambda(Listed));
	CardPane->SetVisibility(TAttribute<EVisibility>::CreateLambda(Carded));

	ChildSlot[
		SNew(SDPIScaler).DPIScale_Lambda([this] { return Scale; })[
		SNew(SBorder).BorderImage(White()).BorderBackgroundColor(Panel.CopyWithNewOpacity(0.96f)).Padding(16.f)[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 0.f, 0.f, 10.f)[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().FillWidth(1.f).VAlign(VAlign_Center)[
					SNew(STextBlock).Font(Font(18, TEXT("Bold"))).ColorAndOpacity(Ink)
					.Text_Lambda([this] { return FText::FromString(Model->Book() ? Model->Book()->Title : FString(TEXT("Map and places"))); })]
				+ SHorizontalBox::Slot().AutoWidth()[Button(TEXT("Back to walking (Esc)"), FOnClicked::CreateSP(this, &SChicagoPlaces::Close))]]
			+ SVerticalBox::Slot().FillHeight(1.f)[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().FillWidth(0.30f)[ListPane.ToSharedRef()]
				+ SHorizontalBox::Slot().FillWidth(0.40f).Padding(12.f, 0.f)[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().FillHeight(1.f)[MapWidget.ToSharedRef()]
					+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 6.f)[
						SNew(SHorizontalBox)
						+ SHorizontalBox::Slot().AutoWidth()[
							SNew(SButton).ContentPadding(FMargin(10.f, 5.f)).OnClicked_Lambda([this] { MapWidget->ShowWhole(!MapWidget->IsWhole()); return FReply::Handled(); })[
								SNew(STextBlock).Font(Font(11, TEXT("Bold"))).Text_Lambda([this] { return FText::FromString(MapWidget->IsWhole() ? TEXT("Close up") : TEXT("Whole field")); })]]]
					+ SVerticalBox::Slot().AutoHeight()[
						SNew(STextBlock).Font(Font(10)).ColorAndOpacity(Quiet).AutoWrapText(true)
						.Text_Lambda([this] { return FText::FromString(Model->Book() ? Model->Book()->StreetsNote : FString()); })]]
				+ SHorizontalBox::Slot().FillWidth(0.36f)[CardPane.ToSharedRef()]]
			+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 8.f, 0.f, 0.f)[
				Words(TEXT("Type to search. Up and Down pick a row, Enter opens it, Esc goes back one step. People, businesses, pictures, liberties and other years are on the web version only."),
					10, Quiet)]]]];
	Sync();
}

TSharedPtr<SWidget> SChicagoPlaces::SearchField() const { return Search; }
TSharedPtr<SWidget> SChicagoPlaces::CardWidget() const { return CardPane; }
TSharedPtr<SWidget> SChicagoPlaces::ListWidget() const { return ListPane; }

TSharedRef<ITableRow> SChicagoPlaces::MakeRow(TSharedPtr<int32> Item, const TSharedRef<STableViewBase>& Table) {
	const FChicagoPlace& P = Model->Book()->Places[*Item];
	const FString* Grade = Model->Book()->GradeLabels.Find(P.Grade);
	const FString Away = P.bPlaced ? ChicagoPlaces::Distance(Model->Visitor.At, P.At) : FString();
	return SNew(STableRow<TSharedPtr<int32>>, Table).Padding(FMargin(6.f, 4.f)).IsEnabled(P.bPlaced)[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().FillWidth(1.f)[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Words(P.Name, 12, Ink, TEXT("Bold"))]
			+ SVerticalBox::Slot().AutoHeight()[Words(P.bPlaced ? P.Sub : P.Name + TEXT(" — no known starting place"), 10, Quiet)]]
		+ SHorizontalBox::Slot().AutoWidth().Padding(8.f, 0.f, 0.f, 0.f)[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)[SNew(STextBlock).Text(FText::FromString(Away)).Font(Font(10)).ColorAndOpacity(Quiet)]
			// Viewpoints, corners and drawn places carry no grade on the web either.
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)[SNew(STextBlock).Text(FText::FromString(Grade ? *Grade : FString())).Font(Font(10)).ColorAndOpacity(GradeInk(P.Grade))]]];
}

void SChicagoPlaces::DrawCard() {
	using E = FChicagoCardLine::EKind;
	CardBox->ClearChildren();
	Shown.Reset();
	const TArray<FChicagoCardLine> Lines = Model->Card();
	auto Put = [this](const TSharedRef<SWidget>& W, float Above) { CardBox->AddSlot().Padding(0.f, Above, 8.f, 0.f)[W]; };
	const bool bFacts = Lines.ContainsByPredicate([](const FChicagoCardLine& L) { return L.Kind == E::Fact; });
	bool bToggle = false;
	for (const FChicagoCardLine& L : Lines) {
		Shown.Add(L.Text);
		if (L.Kind == E::Heading && bFacts && !bToggle) {
			bToggle = true;
			Put(SNew(SCheckBox).IsChecked(Model->ReasonsShown() ? ECheckBoxState::Checked : ECheckBoxState::Unchecked)
				.OnCheckStateChanged_Lambda([this](ECheckBoxState S) { Model->ShowReasons(S == ECheckBoxState::Checked); })[
				Words(TEXT("Show the reasoning for each fact"), 11, Ink)], 12.f);
		}
		switch (L.Kind) {
		case E::Title: Put(Words(L.Text, 20, Ink, TEXT("Bold")), 0.f); break;
		case E::Chip: Put(Words(L.Text, 12, L.Grade.IsEmpty() ? Ink : GradeInk(L.Grade)), 4.f); break;
		case E::Grade: Put(Words(L.Text, 12, GradeInk(L.Grade), TEXT("Bold")), 6.f); break;
		case E::Summary: Put(Words(L.Text, 13, Ink), 10.f); break;
		case E::Heading: Put(Words(L.Text, 14, L.Grade.IsEmpty() ? Ink : GradeInk(L.Grade), TEXT("Bold")), 14.f); break;
		case E::Flag: case E::Review: Put(Words(L.Text, 11, Amber), 8.f); break;
		case E::Fact: Put(Words(L.Text, 12, Ink), 8.f); break;
		case E::Source: Put(Words(L.Text, 11, Ink), 8.f); break;
		case E::Link: Put(SNew(SHyperlink).Text(FText::FromString(L.Text)).ToolTipText(FText::FromString(L.Url))
			.OnNavigate_Lambda([Url = L.Url] {
				if (Url.StartsWith(TEXT("https://")) || Url.StartsWith(TEXT("http://"))) FPlatformProcess::LaunchURL(*Url, nullptr, nullptr);
			}), 2.f); break;
		default: Put(Words(L.Text, 11, Quiet), 2.f); break;
		}
	}
}

void SChicagoPlaces::Sync() {
	if (Drawn == Model->Revision()) return;
	const bool bNewList = Drawn == MAX_uint32 || DrawnQuery != Model->Query() || Rows.Num() != Model->Results().Num();
	Drawn = Model->Revision();
	DrawnQuery = Model->Query();
	TGuardValue<bool> Guard(bSyncing, true);
	if (Search->GetText().ToString() != Model->Query()) Search->SetText(FText::FromString(Model->Query()));
	if (bNewList) {
		Rows.Reset();
		for (const int32 I : Model->Results()) Rows.Add(MakeShared<int32>(I));
		List->RequestListRefresh();
		List->ScrollToTop();
	}
	if (Rows.IsValidIndex(Model->Highlight())) {
		List->SetSelection(Rows[Model->Highlight()], ESelectInfo::Direct);
		List->RequestScrollIntoView(Rows[Model->Highlight()]);
	} else List->ClearSelection();
	// The card is rebuilt whole from the model, so no line of the last place can outlive it.
	DrawCard();
	if (DrawnPlace != Model->Selected()) {
		DrawnPlace = Model->Selected();
		CardBox->ScrollToStart();
		if (DrawnPlace != INDEX_NONE) MapWidget->Reveal(DrawnPlace);
	}
	const FChicagoPlaceBook* Book = Model->Book();
	Jump->SetEnabled(Book && Book->Places.IsValidIndex(DrawnPlace) && Book->Places[DrawnPlace].bPlaced);
}

void SChicagoPlaces::Fit(const FVector2D& Pixels, float ParentScale) {
	// The engine's own curve shrinks text on a small window until it cannot be read. Hold it at
	// full size there, and grow it on a large one.
	const float Wanted = FMath::Clamp(static_cast<float>(FMath::Min(Pixels.X / 1600., Pixels.Y / 900.)), 1.f, 2.5f);
	Scale = Wanted / FMath::Max(ParentScale, 0.01f);
	bNarrow = Pixels.X / Wanted < NarrowBelow;
}
void SChicagoPlaces::Tick(const FGeometry& Geometry, double, float) {
	Fit(FVector2D(Geometry.GetAbsoluteSize()), Geometry.Scale);
	Sync();
}

FReply SChicagoPlaces::Close() { Model->Close(); OnClosed.ExecuteIfBound(); return FReply::Handled(); }
FReply SChicagoPlaces::StepBack() {
	if (Model->Back() == EChicagoBack::ClosedPanel) { OnClosed.ExecuteIfBound(); return FReply::Handled(); }
	Sync();
	return FReply::Handled().SetUserFocus(Search.ToSharedRef());
}
FReply SChicagoPlaces::OnFocusReceived(const FGeometry&, const FFocusEvent&) { return FReply::Handled().SetUserFocus(Search.ToSharedRef()); }

FReply SChicagoPlaces::OnPreviewKeyDown(const FGeometry&, const FKeyEvent& Event) {
	const FKey Key = Event.GetKey();
	if (Key == OpenedBy && Event.IsRepeat() && bOpenerHeld) return FReply::Handled();
	bOpenerHeld = false;
	// A held Esc closes one step, not every step.
	if (Key == EKeys::Escape) return Event.IsRepeat() ? FReply::Handled() : StepBack();
	if (!Search->HasKeyboardFocus()) return FReply::Unhandled();
	if (Key == EKeys::Down || Key == EKeys::Up) { Model->MoveHighlight(Key == EKeys::Down ? 1 : -1); Sync(); return FReply::Handled(); }
	if (Key == EKeys::Enter) { Model->SelectHighlighted(); Sync(); return FReply::Handled(); }
	if ((Key == EKeys::PageDown || Key == EKeys::PageUp) && Model->Selected() != INDEX_NONE) {
		const float Page = CardBox->GetCachedGeometry().GetLocalSize().Y * 0.8f;
		CardBox->SetScrollOffset(FMath::Max(0.f, CardBox->GetScrollOffset() + (Key == EKeys::PageDown ? Page : -Page)));
		return FReply::Handled();
	}
	return FReply::Unhandled();
}
// Nothing typed here goes on to the game, whichever part has the focus.
FReply SChicagoPlaces::OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) { SCompoundWidget::OnKeyDown(Geometry, Event); return FReply::Handled(); }
FReply SChicagoPlaces::OnKeyUp(const FGeometry&, const FKeyEvent& Event) {
	if (Event.GetKey() == OpenedBy) bOpenerHeld = false;
	return FReply::Handled();
}

// ---- the pause screen -------------------------------------------------------

void SChicagoPause::Construct(const FArguments& InArgs) {
	OnResume = InArgs._OnResume;
	auto Choice = [](const TCHAR* Label, FSimpleDelegate Then) {
		return SNew(SBox).Padding(FMargin(0.f, 4.f))[Button(Label, FOnClicked::CreateLambda([Then] { Then.ExecuteIfBound(); return FReply::Handled(); }))];
	};
	const TSharedRef<SVerticalBox> Keys = SNew(SVerticalBox);
	for (const TCHAR* Line : {TEXT("W A S D: walk"), TEXT("Mouse: look"), TEXT("Space: jump"), TEXT("E: open the card of the building you are looking at"),
		TEXT("M: map and places"), TEXT("Esc: close what is open, or pause")}) Keys->AddSlot().AutoHeight().Padding(0.f, 2.f)[Words(Line, 12, Ink)];
	ChildSlot[
		SNew(SBorder).BorderImage(White()).BorderBackgroundColor(FLinearColor(0.f, 0.f, 0.f, 0.6f)).HAlign(HAlign_Center).VAlign(VAlign_Center)[
			SNew(SBorder).BorderImage(White()).BorderBackgroundColor(Panel).Padding(28.f)[
				SNew(SBox).WidthOverride(380.f)[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 0.f, 0.f, 12.f)[Words(TEXT("Paused"), 22, Ink, TEXT("Bold"))]
					+ SVerticalBox::Slot().AutoHeight()[SAssignNew(Resume, SButton).ContentPadding(FMargin(10.f, 5.f))
						.OnClicked_Lambda([this] { OnResume.ExecuteIfBound(); return FReply::Handled(); })[
						SNew(STextBlock).Text(FText::FromString(TEXT("Back to walking (Esc)"))).Font(Font(11, TEXT("Bold")))]]
					+ SVerticalBox::Slot().AutoHeight()[Choice(TEXT("Map and places"), InArgs._OnPlaces)]
					+ SVerticalBox::Slot().AutoHeight()[Choice(TEXT("Restart at the starting point"), InArgs._OnRestart)]
					+ SVerticalBox::Slot().AutoHeight()[Choice(TEXT("Quit"), InArgs._OnQuit)]
					+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 14.f, 0.f, 0.f)[Keys]]]]];
}
FReply SChicagoPause::OnPreviewKeyDown(const FGeometry&, const FKeyEvent& Event) {
	if (Event.GetKey() != EKeys::Escape) return FReply::Unhandled();
	if (!Event.IsRepeat()) OnResume.ExecuteIfBound();
	return FReply::Handled();
}
