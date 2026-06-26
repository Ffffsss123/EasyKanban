const { createRunOncePlugin, withXcodeProject } = require("expo/config-plugins");

const BUNDLE_PHASE_NAME = '"Bundle React Native code and images"';
const BUNDLE_PHASE_OUTPUT_PATHS = [
  '"$(CONFIGURATION_BUILD_DIR)/main.jsbundle"',
  '"$(CONFIGURATION_BUILD_DIR)/$(UNLOCALIZED_RESOURCES_FOLDER_PATH)/main.jsbundle"',
  '"$(CONFIGURATION_BUILD_DIR)/$(UNLOCALIZED_RESOURCES_FOLDER_PATH)/assets"',
  '"$(CONFIGURATION_BUILD_DIR)/$(UNLOCALIZED_RESOURCES_FOLDER_PATH)/ip.txt"',
];
const APP_TARGET_NAME = "KompleteFlow";

const withIosBundleIpOutput = (config) =>
  withXcodeProject(config, (config) => {
    const project = config.modResults.hash.project.objects;
    const phases = project.PBXShellScriptBuildPhase;

    for (const [key, phase] of Object.entries(phases)) {
      if (key.endsWith("_comment") || phase.name !== BUNDLE_PHASE_NAME) {
        continue;
      }

      phase.outputPaths = phase.outputPaths || [];

      for (const outputPath of BUNDLE_PHASE_OUTPUT_PATHS) {
        if (!phase.outputPaths.includes(outputPath)) {
          phase.outputPaths.push(outputPath);
        }
      }
    }

    const appTarget = Object.values(project.PBXNativeTarget).find(
      (target) => target && target.name === APP_TARGET_NAME,
    );

    if (appTarget) {
      const configurationList =
        project.XCConfigurationList[appTarget.buildConfigurationList];

      for (const configuration of configurationList?.buildConfigurations ?? []) {
        const buildConfiguration =
          project.XCBuildConfiguration[configuration.value];
        const buildSettings = buildConfiguration?.buildSettings;

        if (buildSettings?.ENABLE_USER_SCRIPT_SANDBOXING === "YES") {
          // Expo export writes nested asset paths dynamically, which Xcode 26
          // script sandboxing denied with EPERM under KompleteFlow.app/assets.
          buildSettings.ENABLE_USER_SCRIPT_SANDBOXING = "NO";
        }
      }
    }

    return config;
  });

module.exports = createRunOncePlugin(
  withIosBundleIpOutput,
  "with-ios-bundle-ip-output",
  "1.0.0",
);
