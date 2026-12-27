#pragma once
#include "CoreMinimal.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

/**
 * Whose mouse a run listens to. -RenderOffScreen does not settle it: macOS still has the real mouse, and
 * game-only input detaches the pointer of whoever is at the Mac.
 */
enum class EChicagoMouse : uint8 {
	Here,		// someone plays at this Mac: ordinary mouse look
	Browser,	// a streamed run: the player's mouse comes from the page, this Mac's pointer is left alone
	Nobody,		// a test: no mouse at all
};
namespace ChicagoMouse {
	inline EChicagoMouse Whose(const TCHAR* CommandLine, bool bUnattended) {
		if (!bUnattended) return EChicagoMouse::Here;
		FString Url;
		// The first is Pixel Streaming's switch, the second Pixel Streaming 2's.
		const bool bStreamed = FParse::Value(CommandLine, TEXT("PixelStreamingURL="), Url) || FParse::Value(CommandLine, TEXT("PixelStreamingConnectionURL="), Url);
		return bStreamed ? EChicagoMouse::Browser : EChicagoMouse::Nobody;
	}
	inline EChicagoMouse Whose() { return Whose(FCommandLine::Get(), FApp::IsUnattended()); }
}
