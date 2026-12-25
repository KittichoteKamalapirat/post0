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
  configuration.build_settings['MARKETING_VERSION'] = '1.1'
  configuration.build_settings['CURRENT_PROJECT_VERSION'] = '10'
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

# The extensions come first so their objects get their ids before the app's dependencies on them are reached.
share = project.new_target(:app_extension, 'Post0Share', :ios, '17.0')
widgets = project.new_target(:app_extension, 'Post0Widgets', :ios, '17.0')
app = project.new_target(:application, 'Post0', :ios, '17.0')
unit = project.new_target(:unit_test_bundle, 'Post0Tests', :ios, '17.0')
ui = project.new_target(:ui_test_bundle, 'Post0UITests', :ios, '17.0')
widget_tests = project.new_target(:unit_test_bundle, 'Post0WidgetsTests', :ios, '17.0')

[[app, 'com.kittishane.post0'], [share, 'com.kittishane.post0.share'],
 [unit, 'com.kittishane.post0.tests'], [ui, 'com.kittishane.post0.uitests'],
 [widgets, 'com.kittishane.post0.widgets'], [widget_tests, 'com.kittishane.post0.widgetstests']].each do |target, identifier|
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
  settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = configuration.name == 'Debug' ? 'AppIconDev' : 'AppIcon'
end

# The Home Screen widgets share the app group with the app and read the snapshot it writes.
widgets.build_configurations.each do |configuration|
  settings = configuration.build_settings
  settings['GENERATE_INFOPLIST_FILE'] = 'NO'
  settings['INFOPLIST_FILE'] = 'Post0Widgets/Info.plist'
  settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  settings['CODE_SIGN_ENTITLEMENTS'] = 'Post0Widgets/Post0Widgets.entitlements'
  settings['CODE_SIGN_STYLE'] = 'Automatic'
  settings['DEVELOPMENT_TEAM'] = '2G97CBB7LF'
  settings['SKIP_INSTALL'] = 'YES'
  settings['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks'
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

# The share extension and the widgets ship inside the app.
embed_extensions = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed_extensions.symbol_dst_subfolder_spec = :plug_ins
share_dependency, widgets_dependency = [share, widgets].map do |extension|
  app.add_dependency(extension)
  embed_extensions.add_file_reference(extension.product_reference, true).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  app.dependencies.last
end

add_sources(project, app, root, 'Post0')
add_shared(project, [app, share], root)
share_group = add_sources(project, share, root, 'Post0Share')
share.resources_build_phase.add_file_reference(share_group.new_file('PrivacyInfo.xcprivacy'))
add_sources(project, unit, root, 'Post0Tests')
add_sources(project, ui, root, 'Post0UITests')
add_sources(project, widgets, root, 'Post0Widgets')
add_sources(project, widget_tests, root, 'Post0WidgetsTests')
add_resources(project, app, root)

# The widgets draw with the app's own colours: one file, compiled into both.
post0_design = project.main_group.groups.find { |group| group.display_name == 'Shared' }
                      .files.find { |file| file.display_name == 'Post0Design.swift' }
widgets.source_build_phase.add_file_reference(post0_design)

widgets_group = project.main_group.groups.find { |group| group.display_name == 'Post0Widgets' }
widgets_assets = widgets_group.new_group('Resources', 'Resources').new_file('Assets.xcassets')
widgets.resources_build_phase.add_file_reference(widgets_assets)

# The widget views are drawn to images in a test bundle of their own, everything but the extension's entry point.
widgets_group.files.reject { |file| file.display_name == 'Post0WidgetsBundle.swift' }.each do |file|
  widget_tests.source_build_phase.add_file_reference(file)
end
widget_tests.source_build_phase.add_file_reference(post0_design)
widget_tests.resources_build_phase.add_file_reference(widgets_assets)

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

# Post0Today decides what the widgets show. The app writes its snapshot, the widgets read it, and its tests run with
# `swift test` in Packages/Post0Today.
today_package = project.new(Xcodeproj::Project::Object::XCLocalSwiftPackageReference)
today_package.relative_path = 'Packages/Post0Today'
project.root_object.package_references << today_package
[app, widgets, unit, widget_tests].each do |target|
  dependency = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
  dependency.package = today_package
  dependency.product_name = 'Post0Today'
  target.package_product_dependencies << dependency
  build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
  build_file.product_ref = dependency
  target.frameworks_build_phase.files << build_file
end

project.predictabilize_uuids
project.save
project_file = File.join(project_path, 'project.pbxproj')
contents = File.read(project_file)
stable_uuids = {
  share_dependency.uuid => 'Post0Share dependency',
  share_dependency.target_proxy.uuid => 'Post0Share target proxy',
  unit_dependency.uuid => 'Post0Tests dependency',
  unit_dependency.target_proxy.uuid => 'Post0Tests target proxy',
  ui_dependency.uuid => 'Post0UITests dependency',
  ui_dependency.target_proxy.uuid => 'Post0UITests target proxy',
  widgets_dependency.uuid => 'Post0Widgets dependency',
  widgets_dependency.target_proxy.uuid => 'Post0Widgets target proxy'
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
scheme.add_test_target(widget_tests)
scheme.add_test_target(ui)
scheme.save_as(project_path, 'Post0', true)

# Debug builds that never archive: the same scheme with archiving off.
scheme.build_action.entries.each { |entry| entry.build_for_archiving = false }
scheme.save_as(project_path, 'Post0 Dev', true)
