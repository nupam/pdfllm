# Changelog

## 2026-11-27 — A tiny story model inside LinuxPDF

The default RV32 guest now mounts its model and executable at `/resources`. The PDF opens with a generated greeting, accepts a short story starter, and streams the continuation into a form field. A single process keeps the weights loaded between turns.

### History and model selection

Both the PDFLLM origin and upstream LinuxPDF advertised only `main` at `9d6ff29` when checked. The relevant upstream steps were the embedded 9p root filesystem in `82f7970`, the PDF port in `8ef68e7`, the RV32 guest init in `0477c6d`, and the graphical keyboard in `4e8a0c0`. The new entrypoint uses the existing virtio text console and adds a second 9p filesystem for model assets.

| Candidate | Evidence | Decision |
| --- | --- | --- |
| Stories260K | 1,056,540-byte FP32 checkpoint and 6,227-byte tokenizer. An ESP32-S3 port reports 19.13 tokens/s. [Model files](https://huggingface.co/karpathy/tinyllamas/tree/main/stories260K) · [Embedded port](https://github.com/DaveBben/esp32-llm) | Included. Story completion with a seeded dialogue opener fits the training data. |
| Stories15M | 60.8 MB FP32 checkpoint from the same runner family. [Checkpoint](https://huggingface.co/karpathy/tinyllamas/tree/main) | Next same-runtime experiment. Build a separate PDF with its matching tokenizer, then measure peak memory and time to first token. |
| SmolLM2-135M-Instruct | An instruction-tuned model. A Raspberry Pi 3B project reports 179 MB for its Q4_K_M run at 2,048 tokens. [Model card](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) · [Board benchmark](https://github.com/huko9806/tinyllm) | Candidate for conversation. It needs a compatible quantized runtime and a fresh memory budget for the 128 MiB guest. |

### Verification

- Pinned the model and tokenizer at `karpathy/tinyllamas@0bd21da7698eaf29a0d7de3992de8a46ef624add` and the C runner at `karpathy/llama2.c@350e04fe35433e6d2941dce5a1f53308f87058eb`. Verified both downloaded model files against their LFS SHA-256 identifiers in `resources/SHA256SUMS`.
- Ran the reference model on the build host with the dialogue cue `The boy said hello. His friend said, "`, seed 1, temperature 0.8 and top-p 0.9. The generated opening was “Hi, I am the big boy. Do you want to play with me?”
- Booted the project's original RV32 Linux kernel under native TinyEMU, confirmed `resources /resources 9p ro` in `/proc/mounts`, and ran `sha256sum -c SHA256SUMS` in the guest. All six packaged files passed. The static RV32 runner reproduced the greeting and continued `A red fox`.
- Built the modified emulator with Emscripten 1.39.20 fastcomp on macOS under Rosetta. For this verification build, reused the published LinuxPDF RV32 9p root image, installed the changed startup scripts, and packaged the freshly built resources. Executed the generated PDF's page-open JavaScript with a test harness for PDF fields and timers. The guest reached ready state after the greeting, accepted a starter, generated a continuation and returned to ready state.
- In Chrome 158.0.8127.37 on macOS, opened the local PDF, observed the generated greeting, entered `A red fox`, and clicked **Send**. The model continued “was shooting. He saw a big box with a coat on the ground.” The viewer streamed the reply and returned to **Ready for a story starter**. Confirmed all four source URLs were visible on the rendered page.
- The RV64 runner cross-compiled to a static RISC-V ELF. Browser verification covered the default RV32 guest. The delivered local PDF has SHA-256 `eb6656f955cd277aeac36031eea67ca24f41addf9077ff124aaf11efc80b37c2`.
