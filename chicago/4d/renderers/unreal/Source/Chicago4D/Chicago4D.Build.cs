using UnrealBuildTool;
using System.IO;
public class Chicago4D : ModuleRules {
	public Chicago4D(ReadOnlyTargetRules Target) : base(Target) {
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] {"Core", "CoreUObject", "Engine", "InputCore"});
		PrivateDependencyModuleNames.AddRange(new string[] {"ApplicationCore", "Json", "Slate", "SlateCore"});
		// places/build_places.mjs writes these; a build made without them says so in the panel.
		string Places = Path.GetFullPath(Path.Combine(ModuleDirectory, "../../Content/ChicagoData"));
		if (Directory.Exists(Places)) {
			foreach (string Name in Directory.GetFiles(Places, "places_*.json")) RuntimeDependencies.Add(Name, StagedFileType.UFS);
		}
	}
}
