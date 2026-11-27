# PDFLLM

Open the generated PDF in a desktop Chromium-based browser with PDF JavaScript enabled. A RISC-V Linux guest boots, mounts the bundled resources, and runs Stories260K. The opening line comes from model inference with a fixed dialogue cue and sampling seed. Wait for the ready status, enter a short story starter (up to 80 UTF-8 bytes), and click **Send** for a continuation. Each starter begins a new story.

## Build on Linux

From the checkout, run:

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
./build.sh
```

Open `out/linux.pdf`. The default guest is RV32. The existing Alpine build can be selected with `BITS=64 ./build.sh` and requires a host configured for the RISC-V chroot. The build uses the LinuxPDF project's Linux tools, sudo for root filesystem preparation, legacy Emscripten, and Zig for the statically linked guest executable.

## Guest resources

`vendor/tinyllamas` is a pinned Git submodule. Two relative symlinks under `resources/` select the 260K checkpoint and its 512-token tokenizer. The build initializes the submodule, follows the links into a temporary directory, and downloads the two selected objects if the checkout contains Git LFS pointers. It verifies the payloads against `resources/SHA256SUMS` before packaging.

TinyEMU exposes the prepared directory as a second virtio-9p filesystem. The guest mounts it read-only at `/resources` and starts `/resources/start.sh`. The PDF contains a build-time snapshot and runs offline. The mounted `SOURCES` records the model and runner revisions and target architecture. The mounted `SHA256SUMS` also covers the executable, launcher, license and source metadata.

## Origins

- [PDFLLM project](https://github.com/nupam/pdfllm)
- [LinuxPDF by ading2210](https://github.com/ading2210/linuxpdf), the upstream fork and PDF port of [TinyEMU by Fabrice Bellard](https://bellard.org/tinyemu/).
- [llama2.c by Andrej Karpathy](https://github.com/karpathy/llama2.c), the inference runner.
- [Karpathy’s tinyllamas](https://huggingface.co/karpathy/tinyllamas), the Stories260K checkpoint and tokenizer.

## License

This repository is licensed under the GNU GPL v3.

```
ading2210/linuxpdf - Linux running inside a PDF file
Copyright (C) 2025 ading2210

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.
```
