{
  description = "Acre — a fast, local-first personal money tracker built with Rust, Tauri, Tailwind CSS and shadcn/ui.";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
  };

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
      version = "0.1.0";
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          inherit (pkgs) lib;
          pname = "acre";

          # Only the files the frontend build needs.
          frontendSrc = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./package.json
              ./package-lock.json
              ./index.html
              ./vite.config.ts
              ./tsconfig.json
              ./public
              ./src
            ];
          };

          # Vite + React + Tailwind, built offline with dependencies from package-lock.json.
          frontend = pkgs.buildNpmPackage {
            pname = "${pname}-frontend";
            inherit version;
            src = frontendSrc;
            npmDeps = pkgs.importNpmLock { npmRoot = ./.; };
            npmConfigHook = pkgs.importNpmLock.npmConfigHook;
            npmBuildScript = "build";
            installPhase = ''
              runHook preInstall
              mkdir -p $out
              cp -r dist/. $out/
              runHook postInstall
            '';
          };

          # Only the files the Rust build needs.
          backendSrc = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./src-tauri/Cargo.toml
              ./src-tauri/Cargo.lock
              ./src-tauri/build.rs
              ./src-tauri/tauri.conf.json
              ./src-tauri/capabilities
              ./src-tauri/icons
              ./src-tauri/src
            ];
          };

          linuxInputs = with pkgs; [
            webkitgtk_4_1
            gtk3
            libsoup_3
            librsvg
            openssl
            sqlite
            glib-networking
            gdk-pixbuf
            cairo
            pango
            atk
            graphene
            harfbuzz
            libGL
          ];
        in
        {
          default = pkgs.rustPlatform.buildRustPackage {
            pname = pname;
            inherit version;
            src = backendSrc;
            cargoRoot = "src-tauri";
            buildAndTestSubdir = "src-tauri";
            cargoLock.lockFile = ./src-tauri/Cargo.lock;
            # Embed the frontend in the binary instead of pointing at the Vite dev server.
            buildFeatures = [ "custom-protocol" ];
            doCheck = false;

            nativeBuildInputs = with pkgs; [
              pkg-config
              wrapGAppsHook4
            ];
            buildInputs = linuxInputs;

            # Tauri embeds the frontend at compile time (frontendDist: ../dist).
            preBuild = ''
              mkdir -p dist
              cp -r ${frontend}/. dist/
            '';

            # Install only the desktop binary. The default cargo install hook copies the whole
            # release directory (including static libraries and metadata) just to pick binaries.
            installPhase = ''
              runHook preInstall
              install -Dm755 "$(find target -maxdepth 3 -type f -path '*/release/acre' | head -n 1)" "$out/bin/acre"
              runHook postInstall
            '';

            postInstall = ''
              install -Dm644 ${./src-tauri/icons/icon.png} $out/share/icons/hicolor/512x512/apps/dev.acre.ledger.png
              install -Dm644 ${./packaging/dev.acre.ledger.desktop} $out/share/applications/dev.acre.ledger.desktop
              install -Dm644 ${./LICENSE} $out/share/licenses/acre/LICENSE
            '';

            meta = {
              description = "Acre — a fast, local-first personal money tracker built with Rust and Tauri";
              license = lib.licenses.mit;
              mainProgram = "acre";
              platforms = lib.platforms.linux;
            };
          };
        }
      );

      apps = forAllSystems (
        pkgs:
        let
          app = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
        in
        {
          default = {
            type = "app";
            program = pkgs.lib.getExe app;
            meta = {
              description = "Acre — a fast, local-first personal money tracker";
            };
          };
        }
      );

      overlays.default = final: _prev: {
        acre = self.packages.${final.stdenv.hostPlatform.system}.default;
      };

      # NixOS module: programs.acre.enable = true;
      nixosModules.default =
        { config, lib, pkgs, ... }:
        let
          cfg = config.programs.acre;
        in
        {
          options.programs.acre = {
            enable = lib.mkEnableOption "Acre, a local-first personal money tracker";
            package = lib.mkOption {
              type = lib.types.package;
              default = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
              defaultText = lib.literalExpression "acre.packages.${pkgs.stdenv.hostPlatform.system}.default";
              description = "The Acre package to install.";
            };
          };

          config = lib.mkIf cfg.enable {
            environment.systemPackages = [ cfg.package ];
          };
        };

      # Home Manager module with the same option surface.
      homeModules.default =
        { config, lib, pkgs, ... }:
        let
          cfg = config.programs.acre;
        in
        {
          options.programs.acre = {
            enable = lib.mkEnableOption "Acre, a local-first personal money tracker";
            package = lib.mkOption {
              type = lib.types.package;
              default = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
              defaultText = lib.literalExpression "acre.packages.${pkgs.stdenv.hostPlatform.system}.default";
              description = "The Acre package to install.";
            };
          };

          config = lib.mkIf cfg.enable {
            home.packages = [ cfg.package ];
          };
        };

      devShells = forAllSystems (
        pkgs:
        let
          linuxInputs = with pkgs; [
            webkitgtk_4_1
            gtk3
            libsoup_3
            librsvg
            openssl
            glib-networking
            gdk-pixbuf
            cairo
            pango
            atk
            graphene
            harfbuzz
            libGL
          ];
        in
        {
          default = pkgs.mkShell {
            name = "acre";

            packages =
              with pkgs;
              [
                rustc
                cargo
                rustfmt
                clippy
                cargo-tauri
                nodejs_24
                pkg-config
                wrapGAppsHook4
                librsvg
                xvfb
                sqlite
              ]
              ++ linuxInputs;

            env = {
              RUST_SRC_PATH = "${pkgs.rustPlatform.rustLibSrc}";
            };

            shellHook = ''
              echo ""
              echo "  acre — dev shell"
              echo "  ──────────────────────────────────────────────────────"
              echo "  Browser preview (sample ledger):  npm run dev"
              echo "  Desktop app (Tauri + SQLite):     npm run tauri dev"
              echo "  Tests:                            npm test && (cd src-tauri && cargo test)"
              echo "  Release build via Nix:            nix build .#"
              echo ""
            '';
          };
        }
      );

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
