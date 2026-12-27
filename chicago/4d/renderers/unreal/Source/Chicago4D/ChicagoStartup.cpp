#include "CoreMinimal.h"
#include "HAL/LowLevelMemTracker.h"
// Unreal 5.8.2 on macOS can crash before the app's first log line, so on a double-click too. Unless the
// app is run with -LLM, the new game thread switches the engine's memory tracker off and clears it,
// without waiting for a thread that is inside it. The main thread often is: it is still finishing
// macOS's "application opened" event, which allocates. So the main thread waits, allocating nothing,
// from the moment the game thread is started until the tracker says it is configured, which it says
// only after that clear.
//
// Checked against Unreal 5.8.2 only. The clear is in FLLMGlobals::ProcessCommandLineInner
// (Core/Private/HAL/LLM/LLM.cpp); the game thread is started in LaunchMac.cpp's
// applicationDidFinishLaunching. At the next engine update read both again. If the clear is gone, or
// waits for scopes still open, delete this file: nothing else uses it. If bConfigurationComplete is set
// before Clear(), or the game thread starts elsewhere, this file has stopped helping.
#if PLATFORM_MAC && IS_MONOLITHIC && ENABLE_LOW_LEVEL_MEM_TRACKER
#include <CoreFoundation/CoreFoundation.h>
#include <unistd.h>
namespace {
void OnNotice(const char* Name, CFNotificationCallback Call) {
 CFStringRef Notice=CFStringCreateWithCString(nullptr,Name,kCFStringEncodingUTF8);
 CFNotificationCenterAddObserver(CFNotificationCenterGetLocalCenter(),nullptr,Call,Notice,nullptr,CFNotificationSuspensionBehaviorDeliverImmediately);
 CFRelease(Notice);
}
void WaitForTracker(CFNotificationCenterRef, void*, CFNotificationName, const void*, CFDictionaryRef) {
 // Two seconds at most: a start that is stuck for another reason must not be stuck here too.
 for (int32 Ms=0; Ms<2000 && !FLowLevelMemTracker::Get().IsConfigured(); ++Ms) usleep(1000);
}
// Asked for only once the engine's own delegate is in place, so that it is told first and has started
// the game thread by the time the main thread waits.
void WillFinish(CFNotificationCenterRef, void*, CFNotificationName, const void*, CFDictionaryRef) {
 OnNotice("NSApplicationDidFinishLaunchingNotification",&WaitForTracker);
}
struct FWatchLaunch { FWatchLaunch() { OnNotice("NSApplicationWillFinishLaunchingNotification",&WillFinish); } } WatchLaunch;
}
#endif
