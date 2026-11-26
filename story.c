// Reuse the pinned llama2.c tokenizer, sampler and forward pass.
#include <stdint.h>
#define TESTING
#include "run.c"

static void continue_story(Transformer *model, Tokenizer *tokenizer, Sampler *sampler,
                           char *text, int greeting) {
    int tokens[256], count;
    encode(tokenizer, text, 1, 0, tokens, &count);
    int token = tokens[0];
    int limit = count + (greeting ? 40 : 48);
    if (limit > model->config.seq_len) limit = model->config.seq_len;
    for (int pos = 0; pos < limit; pos++) {
        float *logits = forward(model, token, pos);
        if (pos + 1 < count) {
            token = tokens[pos + 1];
            continue;
        }
        int next = sample(sampler, logits);
        if (next == 1 || next == 2) break;
        char *piece = decode(tokenizer, token, next);
        const char *end = greeting ? strchr(piece, '"') : NULL;
        if (end) {
            fwrite(piece, 1, end - piece, stdout);
            break;
        }
        safe_printf(piece);
        fflush(stdout);
        token = next;
    }
    puts("");
}

int main(void) {
    Transformer model;
    Tokenizer tokenizer;
    Sampler sampler;
    char line[192];
    setvbuf(stdout, NULL, _IONBF, 0);
    putchar(30); // Start the PDF transcript.
    build_transformer(&model, "stories260K.bin");
    build_tokenizer(&tokenizer, "tok512.bin", model.config.vocab_size);
    build_sampler(&sampler, model.config.vocab_size, 0.8f, 0.9f, 1);
    continue_story(&model, &tokenizer, &sampler, "The boy said hello. His friend said, \"", 1);

    for (;;) {
        putchar(31); // Tell the PDF it can submit the next line.
        if (!fgets(line, sizeof(line), stdin)) break;
        line[strcspn(line, "\r\n")] = '\0';
        if (line[0]) {
            printf("\n%s", line);
            continue_story(&model, &tokenizer, &sampler, line, 0);
        }
    }
    free_sampler(&sampler);
    free_tokenizer(&tokenizer);
    free_transformer(&model);
    return 0;
}
