#!/usr/bin/env ruby
require 'digest'
require 'xcodeproj'

root = File.expand_path('..', __dir__)
project_path = File.join(root, 'Post0.xcodeproj')
project = Xcodeproj::Project.new(project_path)
project.build_configurations.each do |configuration|
  configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  configuration.build_settings['SWIFT_VERSION'] = '5.0'
  # The app and its extensions must ship the same version, so it lives here and every Info.plist reads it.
  configuration.build_settings['MARKETING_VERSION'] = '1.0'
  configuration.build_settings['CURRENT_PROJECT_VERSION'] = '3'
end

def add_sources(project, targets, root, folder)
  top = project.main_group.new_group(folder, folder)
  Dir.glob(File.join(root, folder, '**', '*.swift')).sort.each do |path|
    relative = path.delete_prefix(File.join(root, folder) + '/')
    names = relative.split('/')
    group = names[0...-1].reduce(top) do |parent, name|
      parent.groups.find { |child| child.display_name == name } || parent.new_group(name, name)
    end
    reference = group.new_file(names.last)
    Array(targets).each { |target| target.source_build_phase.add_file_reference(reference) }
  end
  top
end

# Shared/ holds the code and asset catalogs that more than one product compiles.
def add_shared(project, targets, root)
  group = add_sources(project, targets, root, 'Shared')
  Dir.glob(File.join(root, 'Shared', '*.xcassets')).sort.each do |path|
    reference = group.new_file(File.basename(path))
    Array(targets).each { |target| target.resources_build_phase.add_file_reference(reference) }
  end
end

def add_resources(project, target, root)
  post0_group = project.main_group.groups.find { |group| group.display_name == 'Post0' }
  resources_group = post0_group.new_group('Resources', 'Resources')

  Dir.glob(File.join(root, 'Post0', 'Resources', '*')).sort.each do |path|
    next if File.basename(path) == 'Info.plist' || File.basename(path).end_with?('.entitlements')

    file_reference = resources_group.new_file(File.basename(path))
    target.resources_build_phase.add_file_reference(file_reference)
  end
end

# The extension comes first so its objects get their ids before the app's dependency on it is reached.
share = project.new_target(:app_extension, 'Post0Share', :ios, '17.0')
app = project.new_target(:application, 'Post0', :ios, '17.0')
unit = project.new_target(:unit_test_bundle, 'Post0Tests', :ios, '17.0')
ui = project.new_target(:ui_test_bundle, 'Post0UITests', :ios, '17.0')

[[app, 'com.kittishane.post0'], [share, 'com.kittishane.post0.share'],
 [unit, 'com.kittishane.post0.tests'], [ui, 'com.kittishane.post0.uitests']].each do |target, identifier|
  target.build_configurations.each do |configuration|
    settings = configuration.build_settings
    settings['PRODUCT_BUNDLE_IDENTIFIER'] = identifier
    settings['GENERATE_INFOPLIST_FILE'] = 'YES'
    settings['SWIFT_VERSION'] = '5.0'
    settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
    settings['TARGETED_DEVICE_FAMILY'] = '1,2'
  end
end

app.build_configurations.each do |configuration|
  settings = configuration.build_settings
  settings['GENERATE_INFOPLIST_FILE'] = 'NO'
  settings['INFOPLIST_FILE'] = 'Post0/Resources/Info.plist'
  settings['PRODUCT_NAME'] = 'Post0'
  settings['PRODUCT_MODULE_NAME'] = 'Post0'
  settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = configuration.name == 'Debug' ? 'AppIconDev' : 'AppIcon'
  settings['CODE_SIGN_ENTITLEMENTS'] = 'Post0/Resources/Post0.entitlements'
  settings['CODE_SIGN_STYLE'] = 'Automatic'
  settings['DEVELOPMENT_TEAM'] = '2G97CBB7LF'
  settings['GOOGLE_IOS_CLIENT_ID'] = '505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne.apps.googleusercontent.com'
  settings['GOOGLE_REVERSED_CLIENT_ID'] = 'com.googleusercontent.apps.505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne'
  settings['GOOGLE_SERVER_CLIENT_ID'] = '505093554934-alkd3pekt0ss6lbg7o9s37tff30quhm8.apps.googleusercontent.com'
end

share.build_configurations.each do |configuration|
  settings = configuration.build_settings
  settings['GENERATE_INFOPLIST_FILE'] = 'NO'
  settings['INFOPLIST_FILE'] = 'Post0Share/Info.plist'
  settings['PRODUCT_NAME'] = 'Post0Share'
  settings['PRODUCT_MODULE_NAME'] = 'Post0Share'
  settings['CODE_SIGN_ENTITLEMENTS'] = 'Post0Share/Post0Share.entitlements'
  settings['CODE_SIGN_STYLE'] = 'Automatic'
  settings['DEVELOPMENT_TEAM'] = '2G97CBB7LF'
  settings['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
  settings['SKIP_INSTALL'] = 'YES'
  settings['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
end

unit.build_configurations.each do |configuration|
  configuration.build_settings['TEST_HOST'] = '$(BUILT_PRODUCTS_DIR)/Post0.app/Post0'
  configuration.build_settings['BUNDLE_LOADER'] = '$(TEST_HOST)'
end
ui.build_configurations.each do |configuration|
  configuration.build_settings['TEST_TARGET_NAME'] = 'Post0'
end
unit.add_dependency(app)
ui.add_dependency(app)
unit_dependency = unit.dependencies.last
ui_dependency = ui.dependencies.last

# The share extension ships inside the app.
app.add_dependency(share)
app_dependency = app.dependencies.last
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.dst_subfolder_spec = '13'
embed.add_file_reference(share.product_reference, true).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

add_sources(project, app, root, 'Post0')
add_shared(project, [app, share], root)
share_group = add_sources(project, share, root, 'Post0Share')
share.resources_build_phase.add_file_reference(share_group.new_file('PrivacyInfo.xcprivacy'))
add_sources(project, unit, root, 'Post0Tests')
add_sources(project, ui, root, 'Post0UITests')
add_resources(project, app, root)

google_package = project.new(Xcodeproj::Project::Object::XCRemoteSwiftPackageReference)
google_package.repositoryURL = 'https://github.com/google/GoogleSignIn-iOS.git'
google_package.requirement = {
  'kind' => 'upToNextMajorVersion',
  'minimumVersion' => '9.0.0'
}
project.root_object.package_references << google_package
%w[GoogleSignIn GoogleSignInSwift].each do |product_name|
  dependency = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
  dependency.package = google_package
  dependency.product_name = product_name
  app.package_product_dependencies << dependency
  build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
  build_file.product_ref = dependency
  app.frameworks_build_phase.files << build_file
end

revenuecat_package = project.new(Xcodeproj::Project::Object::XCRemoteSwiftPackageReference)
revenuecat_package.repositoryURL = 'https://github.com/RevenueCat/purchases-ios.git'
revenuecat_package.requirement = {
  'kind' => 'upToNextMajorVersion',
  'minimumVersion' => '5.99.0'
}
project.root_object.package_references << revenuecat_package
dependency = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
dependency.package = revenuecat_package
dependency.product_name = 'RevenueCat'
app.package_product_dependencies << dependency
build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
build_file.product_ref = dependency
app.frameworks_build_phase.files << build_file

project.predictabilize_uuids
project.save
project_file = File.join(project_path, 'project.pbxproj')
contents = File.read(project_file)
stable_uuids = {
  app_dependency.uuid => 'Post0 dependency',
  app_dependency.target_proxy.uuid => 'Post0 target proxy',
  unit_dependency.uuid => 'Post0Tests dependency',
  unit_dependency.target_proxy.uuid => 'Post0Tests target proxy',
  ui_dependency.uuid => 'Post0UITests dependency',
  ui_dependency.target_proxy.uuid => 'Post0UITests target proxy'
}
stable_uuids.each_key.with_index do |generated, index|
  contents.gsub!(generated, "POST0UUIDPLACEHOLDER#{index}")
end
stable_uuids.each_value.with_index do |name, index|
  contents.gsub!("POST0UUIDPLACEHOLDER#{index}", Digest::SHA256.hexdigest(name).upcase[0, 24])
end
contents.sub!(%r{(/\* Begin PBXContainerItemProxy section \*/\n)(.*?)(/\* End PBXContainerItemProxy section \*/)}m) do
  header = Regexp.last_match(1)
  body = Regexp.last_match(2)
  footer = Regexp.last_match(3)
  blocks = body.scan(/\t\t[0-9A-F]{24} \/\* PBXContainerItemProxy \*\/ = \{\n.*?\t\t\};\n/m)
  header + blocks.sort.join + "\n" + footer
end
contents.sub!(%r{(/\* Begin PBXTargetDependency section \*/\n)(.*?)(/\* End PBXTargetDependency section \*/)}m) do
  header = Regexp.last_match(1)
  body = Regexp.last_match(2)
  footer = Regexp.last_match(3)
  blocks = body.scan(/\t\t[0-9A-F]{24} \/\* PBXTargetDependency \*\/ = \{\n.*?\t\t\};\n/m)
  header + blocks.sort.join + "\n" + footer
end
File.write(project_file, contents)

scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
scheme.add_test_target(unit)
scheme.add_test_target(ui)
scheme.save_as(project_path, 'Post0', true)
