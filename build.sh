#!/bin/bash

set -e
set -x

BITS=${BITS:-32}
case "$BITS" in 32|64) ;; *) echo "BITS must be 32 or 64" >&2; exit 1 ;; esac

if [ ! -d "./emsdk" ]; then
  git clone https://github.com/emscripten-core/emsdk.git --branch 1.39.20
  ./emsdk/emsdk install 1.39.20-fastcomp
  ./emsdk/emsdk activate 1.39.20-fastcomp
fi

source ./emsdk/emsdk_env.sh >/dev/null 2>&1
source ./.venv/bin/activate >/dev/null 2>&1

mkdir -p out build
if [ ! -f "build/vm.tar.gz" ]; then
  wget "https://bellard.org/tinyemu/diskimage-linux-riscv-2018-09-23.tar.gz" -O build/vm.tar.gz
fi
if [ ! -d "build/vm" ]; then
  tar -xf build/vm.tar.gz -C build
  mv build/diskimage* build/vm
fi

if [ "$1" = "clean" ]; then
  emmake make -C tinyemu/ -f Makefile.pdfjs clean
fi
emmake make -C tinyemu/ -f Makefile.pdfjs -j$(nproc --all) "js/riscvemu$BITS.js"


if [ ! -f "build/pako.min.js" ]; then
  wget "https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako.min.js" -O "build/pako.min.js"
fi

if [ ! -f "build/build_files" ]; then
  gcc tinyemu/build_filelist.c tinyemu/fs_utils.c tinyemu/cutils.c -o build/build_files
fi

get_alpine_rootfs() {
  wget https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/riscv64/latest-releases.yaml -O build/alpine-releases.yaml
  download_filename="$(grep "alpine-minirootfs-" build/alpine-releases.yaml | head -n1 | awk '{print $NF}')"
  download_url="https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/riscv64/$download_filename"
  wget "$download_url" -O "build/$download_filename"
  mkdir -p "build/alpine"
  tar -xf "build/$download_filename" -C "build/alpine"

  #install base packages
  echo "nameserver 1.1.1.1" > "build/alpine/etc/resolv.conf"
  sudo chroot "build/alpine" apk add --no-cache agetty fastfetch nano htop

  #set up autologin
  echo "hvc0::respawn:/sbin/agetty --autologin root hvc0 linux" > "build/alpine/etc/inittab"
  echo "#!/bin/sh
mount -t proc none /proc
mount -t sysfs none /sys
hostname -F /etc/hostname
echo 'VM boot complete' > /dev/hvc0
fastfetch -l small" > "build/alpine/root/.profile"
  chmod +x "build/alpine/root/.profile"

  #set hostname and motd
  echo "linuxpdf" > "build/alpine/etc/hostname"
  echo -n "" > "build/alpine/etc/motd"

  #compile demos
  mkdir -p build/alpine/root/demos/
  git clone "https://github.com/kevinboone/fblife" build/alpine/root/demos/fblife
  echo '#!/bin/sh
set -e
set +x
apk add --no-cache gcc make musl-dev linux-headers

cd /root/demos/fblife
echo -e "#include <stdint.h>\n$(cat src/defs.h)" > src/defs.h
make
mv fblife /root/

cd /
apk del gcc make musl-dev linux-headers
rm -rf /root/demos
' > build/alpine/tmp/setup.sh
  chmod +x build/alpine/tmp/setup.sh
  sudo chroot "build/alpine" /bin/sh /tmp/setup.sh
}

get_img_rootfs() {
  mkdir -p build/mountpoint
  sudo mount -o ro build/vm/root-riscv$BITS.bin build/mountpoint
  sudo cp -ar build/mountpoint build/root
  sudo umount build/mountpoint
  rm -rf build/mountpoint
}

#use a 9pfs mount for the root - more efficient
build_files() {
  [ "$BITS" = "64" ] && root_dir="build/alpine" || root_dir="build/root"
  if [ ! -d "$root_dir" ]; then
    if [ "$BITS" = "64" ]; then
      get_alpine_rootfs
    else
      get_img_rootfs
    fi
  fi

  sudo install -D -m 755 guest-resources.sh "$root_dir/sbin/guest-resources.sh"
  if [ "$BITS" = "32" ]; then
    sudo install -m 755 init "$root_dir/sbin/init"
  else
    sudo sed -i 's/tty1::respawn:.*agetty --autologin root tty0 linux/hvc0::respawn:\/sbin\/agetty --autologin root hvc0 linux/' "$root_dir/etc/inittab"
  fi
  if [ "$BITS" = "64" ] && ! grep -Fxq 'exec /sbin/guest-resources.sh' "$root_dir/root/.profile"; then
    echo 'exec /sbin/guest-resources.sh' | sudo tee -a "$root_dir/root/.profile" >/dev/null
  fi
  mkdir -p "$bundle/root/files"
  sudo build/build_files "$root_dir" "$bundle/root"
  ./prepare-resources.sh "$BITS" "$stage/resources"
  build/build_files "$stage/resources" "$bundle/resources"
}

GIT_LFS_SKIP_SMUDGE=1 git submodule update --init -- vendor/tinyllamas
stage=$(mktemp -d build/package.XXXXXX)
trap 'rm -rf "$stage"' EXIT
bundle="$stage/files"
mkdir "$bundle"
build_files
cp vm_$BITS.cfg build/vm/bbl$BITS.bin build/vm/kernel-riscv$BITS.bin "$bundle"

python3 embed_files.py file_template.js "$bundle" build/files.js
cat build/pako.min.js build/files.js pdflinux.js tinyemu/js/riscvemu$BITS.js > out/compiled.js

python3 gen_pdf.py out/compiled.js out/linux.pdf
cp web/* out