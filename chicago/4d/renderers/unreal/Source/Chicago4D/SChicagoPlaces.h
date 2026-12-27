#pragma once
// T-1475: the map and the place panel, drawn from FChicagoPlacesModel and nothing else.
#include "ChicagoPlaces.h"
#include "Styling/SlateBrush.h"
#include "UObject/StrongObjectPtr.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SLeafWidget.h"

class SEditableTextBox;
class SScrollBox;
class UTexture2D;
class ITableRow;
class STableViewBase;
template <typename ItemType> class SListView;

/** Ground, streets, footprints, the player and the chosen place. North is always up and the arrow turns.
 *  Two views, as the web's map has: close up around the player, or the whole field. Click to choose. */
class SChicagoMap : public SLeafWidget {
public:
	SLATE_BEGIN_ARGS(SChicagoMap) {}
		SLATE_ARGUMENT(TSharedPtr<FChicagoPlacesModel>, Model)
	SLATE_END_ARGS()
	void Construct(const FArguments& InArgs);

	void Rebuild();	// the year's file changed
	void ShowWhole(bool bShow) { bWhole = bShow; }
	bool IsWhole() const { return bWhole; }
	/** Show a place: the whole field, when it stands outside the close view. */
	void Reveal(int32 Place);
	FVector2D ToLocal(const FVector2D& EastNorth, const FVector2D& Size) const;
	FVector2D ToWorld(const FVector2D& Local, const FVector2D& Size) const;

	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(320., 240.); }
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Clip, FSlateWindowElementList& Out,
		int32 Layer, const FWidgetStyle& Style, bool bParentEnabled) const override;
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
private:
	/** Pixels to the metre, and the point at the middle of the widget. */
	double Frame(const FVector2D& Size, FVector2D& Centre) const;
	TSharedPtr<FChicagoPlacesModel> Model;
	TStrongObjectPtr<UTexture2D> GroundTexture;
	FSlateBrush GroundBrush;
	bool bWhole = false;
};

DECLARE_DELEGATE_OneParam(FOnChicagoJump, int32);

/** Search, list, map and card over the whole window. Reads one column fewer under 1100 units wide. */
class SChicagoPlaces : public SCompoundWidget {
public:
	SLATE_BEGIN_ARGS(SChicagoPlaces) {}
		SLATE_ARGUMENT(TSharedPtr<FChicagoPlacesModel>, Model)
		SLATE_EVENT(FSimpleDelegate, OnClosed)
		SLATE_EVENT(FOnChicagoJump, OnJump)
		/** The key that opened the panel, whose own character must not land in the search box. */
		SLATE_ARGUMENT(FKey, OpenedBy)
	SLATE_END_ARGS()
	void Construct(const FArguments& InArgs);

	TSharedPtr<SWidget> SearchField() const;
	TSharedPtr<SWidget> CardWidget() const;
	TSharedPtr<SWidget> ListWidget() const;
	TSharedRef<SChicagoMap> Map() const { return MapWidget.ToSharedRef(); }
	TSharedPtr<SWidget> JumpButton() const { return Jump; }
	/** Every line the card is showing now, for a test to read back. */
	const TArray<FString>& CardText() const { return Shown; }
	/** Lay out for a window of this many pixels under a parent already scaled by ParentScale. */
	void Fit(const FVector2D& Pixels, float ParentScale);
	bool IsNarrow() const { return bNarrow; }
	/** Draw what the model says now. Tick calls it; a test may. */
	void Sync();

	virtual void Tick(const FGeometry& Geometry, double Now, float Delta) override;
	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual FReply OnFocusReceived(const FGeometry& Geometry, const FFocusEvent& Event) override;
	virtual FReply OnPreviewKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnKeyUp(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnMouseButtonDown(const FGeometry&, const FPointerEvent&) override { return FReply::Handled(); }
	virtual FReply OnMouseWheel(const FGeometry&, const FPointerEvent&) override { return FReply::Handled(); }
private:
	TSharedRef<ITableRow> MakeRow(TSharedPtr<int32> Item, const TSharedRef<STableViewBase>& Table);
	void DrawCard();
	FReply Close();
	FReply StepBack();

	TSharedPtr<FChicagoPlacesModel> Model;
	FSimpleDelegate OnClosed;
	FOnChicagoJump OnJump;
	TSharedPtr<SEditableTextBox> Search;
	TSharedPtr<SListView<TSharedPtr<int32>>> List;
	TSharedPtr<SChicagoMap> MapWidget;
	TSharedPtr<SScrollBox> CardBox;
	TSharedPtr<SWidget> CardPane, ListPane, Jump;
	TArray<TSharedPtr<int32>> Rows;
	TArray<FString> Shown;
	FKey OpenedBy;
	uint32 Drawn = MAX_uint32;
	int32 DrawnPlace = INDEX_NONE;
	FString DrawnQuery;
	float Scale = 1.f;
	bool bNarrow = false, bOpenerHeld = true, bSyncing = false;
};

/** The town stopped, with every key listed and the only ways to restart and quit. */
class SChicagoPause : public SCompoundWidget {
public:
	SLATE_BEGIN_ARGS(SChicagoPause) {}
		SLATE_EVENT(FSimpleDelegate, OnResume)
		SLATE_EVENT(FSimpleDelegate, OnPlaces)
		SLATE_EVENT(FSimpleDelegate, OnRestart)
		SLATE_EVENT(FSimpleDelegate, OnQuit)
	SLATE_END_ARGS()
	void Construct(const FArguments& InArgs);
	TSharedPtr<SWidget> First() const { return Resume; }
	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual FReply OnPreviewKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnMouseButtonDown(const FGeometry&, const FPointerEvent&) override { return FReply::Handled(); }
private:
	FSimpleDelegate OnResume;
	TSharedPtr<SWidget> Resume;
};
