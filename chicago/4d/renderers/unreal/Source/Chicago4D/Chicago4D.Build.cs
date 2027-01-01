using UnrealBuildTool;
using System.IO;
public class Chicago4D : ModuleRules {
	public Chicago4D(ReadOnlyTargetRules Target) : base(Target) {
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] {"Core", "CoreUObject", "Engine", "InputCore"});
		PrivateDependencyModuleNames.AddRange(new string[] {"ApplicationCore", "Json", "RenderCore", "RHI", "Slate", "SlateCore"});
		// places/build_places.mjs writes these; a build made without them says so in the panel.
		string Places = Path.GetFullPath(Path.Combine(ModuleDirectory, "../../Content/ChicagoData"));
		if (Directory.Exists(Places)) {
			foreach (string Name in Directory.GetFiles(Places, "places_*.json")) RuntimeDependencies.Add(Name, StagedFileType.UFS);
			// T-4699: the ground plants of a year, one packed file a tile.
			string Plants = Path.Combine(Places, "Plants");
			if (Directory.Exists(Plants)) foreach (string Name in Directory.GetFiles(Plants, "*.bin", SearchOption.AllDirectories)) RuntimeDependencies.Add(Name, StagedFileType.UFS);
			// The people of a year, one packed list.
			string Life = Path.Combine(Places, "Life");
			if (Directory.Exists(Life)) foreach (string Name in Directory.GetFiles(Life, "*.bin", SearchOption.AllDirectories)) RuntimeDependencies.Add(Name, StagedFileType.UFS);
		}
	}
}
