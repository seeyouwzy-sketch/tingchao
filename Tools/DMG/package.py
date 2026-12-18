"""Build and sign both drag-to-install images from verified Developer ID bundles."""
import hashlib
import os
from pathlib import Path
import plistlib
import subprocess
import sys
from tempfile import TemporaryDirectory

import dmgbuild

HERE = Path(__file__).resolve().parent
TARGETS = {"arm64": "Apple 芯片", "x86_64": "Intel"}
APP = "听潮.app"


def run(*args):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE).stdout.strip()


def verify_image(image, original):
    """Check the final mounted app too. Finder flags can invalidate a signed bundle."""
    run("codesign", "--verify", "--strict", image)
    run("hdiutil", "verify", "-quiet", image)
    result = subprocess.check_output(["hdiutil", "attach", "-readonly", "-nobrowse",
                                      "-noautoopen", "-plist", image])
    volume = next(e for e in plistlib.loads(result)["system-entities"] if "mount-point" in e)
    root = Path(volume["mount-point"])
    try:
        if os.readlink(root / "Applications") != "/Applications":
            raise ValueError("Applications shortcut points to the wrong location")
        run("codesign", "--verify", "--deep", "--strict", root / APP)
        run("diff", "-qr", original / "Contents", root / APP / "Contents")
    finally:
        run("hdiutil", "detach", volume["dev-entry"])


def package(source, destination, identity):
    bundles = {arch: source / arch / APP for arch in TARGETS}
    versions = set()
    for arch, app in bundles.items():
        run("codesign", "--verify", "--deep", "--strict", "-R",
            "=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists", app)
        info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
        if run("lipo", "-archs", app / "Contents/MacOS" / info["CFBundleExecutable"]) != arch:
            raise ValueError(f"Unexpected architecture in {app}")
        versions.add((info["CFBundleShortVersionString"], info["CFBundleVersion"], info["CFBundleIdentifier"]))
    if len(versions) != 1:
        raise ValueError("Both packages must come from the same release")
    version, _, identifier = versions.pop()
    resources = bundles["arm64"] / "Contents/Resources"
    run("diff", "-qr", resources, bundles["x86_64"] / "Contents/Resources")

    destination.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as tmp:
        stage = Path(tmp)
        run("swift", HERE / "Backdrop.swift", resources / "Web", stage)
        checks = []
        for arch, label in TARGETS.items():
            name = f"Tide-{version}-{arch}"
            image = stage / (name + ".dmg")
            dmgbuild.build_dmg(str(image), f"听潮 · {label}", settings={
                "format": "UDZO", "filesystem": "HFS+", "size": "96m",
                "files": [str(bundles[arch])], "symlinks": {"Applications": "/Applications"},
                "hide": [".background.tiff", ".VolumeIcon.icns"],
                "icon": str(resources / "Tide.icns"),
                "background": str(stage / "Bay.png"),
                "window_rect": ((200, 155), (640, 400)),
                "icon_locations": {
                    APP: (180, 140), "Applications": (460, 140),
                    ".background.tiff": (180, 520), ".VolumeIcon.icns": (460, 520),
                },
                "icon_size": 104, "text_size": 14,
            })
            run("codesign", "--sign", identity, "--timestamp", "--identifier",
                f"{identifier}.diskimage.{arch}", image)
            verify_image(image, bundles[arch])
            line = f"{hashlib.sha256(image.read_bytes()).hexdigest()}  {image.name}\n"
            checks.append(line)
            (stage / (image.name + ".sha256.txt")).write_text(line)
            print(image.name, image.stat().st_size, flush=True)
        (stage / "SHA256SUMS.txt").write_text("".join(checks))
        for file in [*stage.glob("*.dmg"), *stage.glob("*.txt")]:
            file.replace(destination / file.name)


if __name__ == "__main__":
    if len(sys.argv) != 3 or not os.environ.get("TIDE_SIGN_IDENTITY"):
        sys.exit("TIDE_SIGN_IDENTITY=<Developer ID> python package.py <bundles> <downloads>")
    package(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), os.environ["TIDE_SIGN_IDENTITY"])
