#!/bin/bash
# b.sh: turn the shaders into WebGL and build the client with the stand-ins for Unity. Run in the work copy of this folder, with EDEN_REPO set.
python3 conv.py | grep -v "^{"
cat > fake.csproj <<P
<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><LangVersion>9.0</LangVersion><EnableDefaultCompileItems>false</EnableDefaultCompileItems><Nullable>disable</Nullable><ImplicitUsings>disable</ImplicitUsings><AllowUnsafeBlocks>true</AllowUnsafeBlocks><NoWarn>CS0649;CS0660;CS0661;CS0414;CS0618</NoWarn></PropertyGroup>
<ItemGroup><Compile Include="$EDEN_REPO/unity/Eden3D/Assets/Eden/Net/*.cs"/><Compile Include="$EDEN_REPO/unity/Eden3D/Assets/Eden/World/*.cs" Exclude="$EDEN_REPO/unity/Eden3D/Assets/Eden/World/Near.cs"/><Compile Include="$EDEN_REPO/unity/Eden3D/Assets/Eden/Screens/*.cs"/><Compile Include="*.cs"/><PackageReference Include="Newtonsoft.Json" Version="13.0.3"/></ItemGroup></Project>
P
dotnet build -c Release -o bin/out fake.csproj 2>&1 | grep -E " error " | sort -u | head
