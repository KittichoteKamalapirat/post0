#!/usr/bin/env ruby
require 'digest'
require 'xcodeproj'

root = File.expand_path('..', __dir__)
project_path = File.join(root, 'Postiz.xcodeproj')
project = Xcodeproj::Project.new(project_path)
project.build_configurations.each do |configuration|
  configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  configuration.build_settings['SWIFT_VERSION'] = '5.0'
end

def add_sources(project, target, root, folder)
  top = project.main_group.new_group(folder, folder)
  Dir.glob(File.join(root, folder, '**', '*.swift')).sort.each do |path|
    relative = path.delete_prefix(File.join(root, folder) + '/')
    names = relative.split('/')
    group = names[0...-1].reduce(top) do |parent, name|
      parent.groups.find { |child| child.display_name == name } || parent.new_group(name, name)
    end
    target.source_build_phase.add_file_reference(group.new_file(names.last))
  end
end

def add_resources(project, target, root)
  postiz_group = project.main_group.groups.find { |group| group.display_name == 'Postiz' }
  resources_group = postiz_group.new_group('Resources', 'Resources')

  Dir.glob(File.join(root, 'Postiz', 'Resources', '*')).sort.each do |path|
    next if File.basename(path) == 'Info.plist' || File.basename(path).end_with?('.entitlements')

    file_reference = resources_group.new_file(File.basename(path))
    target.resources_build_phase.add_file_reference(file_reference)
  end
end

app = project.new_target(:application, 'Postiz', :ios, '17.0')
unit = project.new_target(:unit_test_bundle, 'PostizTests', :ios, '17.0')
ui = project.new_target(:ui_test_bundle, 'PostizUITests', :ios, '17.0')

[[app, 'com.kittishane.post0'], [unit, 'com.kittishane.post0.tests'], [ui, 'com.kittishane.post0.uitests']].each do |target, identifier|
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
  settings['INFOPLIST_FILE'] = 'Postiz/Resources/Info.plist'
  settings['PRODUCT_NAME'] = 'Post0'
  settings['PRODUCT_MODULE_NAME'] = 'Postiz'
  settings['CODE_SIGN_ENTITLEMENTS'] = 'Postiz/Resources/Post0.entitlements'
  settings['CODE_SIGN_STYLE'] = 'Automatic'
  settings['DEVELOPMENT_TEAM'] = '2G97CBB7LF'
  settings['GOOGLE_IOS_CLIENT_ID'] = '505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne.apps.googleusercontent.com'
  settings['GOOGLE_REVERSED_CLIENT_ID'] = 'com.googleusercontent.apps.505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne'
  settings['GOOGLE_SERVER_CLIENT_ID'] = '505093554934-alkd3pekt0ss6lbg7o9s37tff30quhm8.apps.googleusercontent.com'
end

unit.build_configurations.each do |configuration|
  configuration.build_settings['TEST_HOST'] = '$(BUILT_PRODUCTS_DIR)/Post0.app/Post0'
  configuration.build_settings['BUNDLE_LOADER'] = '$(TEST_HOST)'
end
ui.build_configurations.each do |configuration|
  configuration.build_settings['TEST_TARGET_NAME'] = 'Postiz'
end
unit.add_dependency(app)
ui.add_dependency(app)
unit_dependency = unit.dependencies.last
ui_dependency = ui.dependencies.last

add_sources(project, app, root, 'Postiz')
add_sources(project, unit, root, 'PostizTests')
add_sources(project, ui, root, 'PostizUITests')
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
  unit_dependency.uuid => 'PostizTests dependency',
  unit_dependency.target_proxy.uuid => 'PostizTests target proxy',
  ui_dependency.uuid => 'PostizUITests dependency',
  ui_dependency.target_proxy.uuid => 'PostizUITests target proxy'
}
stable_uuids.each_key.with_index do |generated, index|
  contents.gsub!(generated, "POSTIZUUIDPLACEHOLDER#{index}")
end
stable_uuids.each_value.with_index do |name, index|
  contents.gsub!("POSTIZUUIDPLACEHOLDER#{index}", Digest::SHA256.hexdigest(name).upcase[0, 24])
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
scheme.save_as(project_path, 'Postiz', true)
