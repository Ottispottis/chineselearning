// Puheentunnistuksen raskain laskenta (matriisikertolasku) WebAssemblyn SIMD-käskyillä.
// Käännös: sh tools/speech/build-kernel.sh, joka kirjoittaa tiedoston src/lib/kernel.ts.
#include <wasm_simd128.h>

// out += a (n × k) · b (k × m). Neljä riviä ja kahdeksan saraketta kerrallaan pysyy rekistereissä.
__attribute__((export_name("gemm"))) void gemm(const float *a, const float *b, float *out, int n, int k, int m) {
  int i = 0;
  for (; i < n; i += 4) {
    int rows = n - i < 4 ? n - i : 4;
    int j = 0;
    for (; j + 8 <= m; j += 8) {
      v128_t s[4][2];
      for (int r = 0; r < rows; r++) {
        s[r][0] = wasm_v128_load(out + (i + r) * m + j);
        s[r][1] = wasm_v128_load(out + (i + r) * m + j + 4);
      }
      if (rows == 4) {
        v128_t s00 = s[0][0], s01 = s[0][1], s10 = s[1][0], s11 = s[1][1], s20 = s[2][0], s21 = s[2][1], s30 = s[3][0], s31 = s[3][1];
        const float *a0 = a + i * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *q = b + j;
        for (int p = 0; p < k; p++, q += m) {
          v128_t x = wasm_v128_load(q), y = wasm_v128_load(q + 4);
          v128_t v = wasm_f32x4_splat(a0[p]);
          s00 = wasm_f32x4_add(s00, wasm_f32x4_mul(v, x));
          s01 = wasm_f32x4_add(s01, wasm_f32x4_mul(v, y));
          v = wasm_f32x4_splat(a1[p]);
          s10 = wasm_f32x4_add(s10, wasm_f32x4_mul(v, x));
          s11 = wasm_f32x4_add(s11, wasm_f32x4_mul(v, y));
          v = wasm_f32x4_splat(a2[p]);
          s20 = wasm_f32x4_add(s20, wasm_f32x4_mul(v, x));
          s21 = wasm_f32x4_add(s21, wasm_f32x4_mul(v, y));
          v = wasm_f32x4_splat(a3[p]);
          s30 = wasm_f32x4_add(s30, wasm_f32x4_mul(v, x));
          s31 = wasm_f32x4_add(s31, wasm_f32x4_mul(v, y));
        }
        s[0][0] = s00, s[0][1] = s01, s[1][0] = s10, s[1][1] = s11, s[2][0] = s20, s[2][1] = s21, s[3][0] = s30, s[3][1] = s31;
      } else {
        for (int r = 0; r < rows; r++) {
          const float *q = b + j, *ar = a + (i + r) * k;
          v128_t u = s[r][0], w = s[r][1];
          for (int p = 0; p < k; p++, q += m) {
            v128_t v = wasm_f32x4_splat(ar[p]);
            u = wasm_f32x4_add(u, wasm_f32x4_mul(v, wasm_v128_load(q)));
            w = wasm_f32x4_add(w, wasm_f32x4_mul(v, wasm_v128_load(q + 4)));
          }
          s[r][0] = u, s[r][1] = w;
        }
      }
      for (int r = 0; r < rows; r++) {
        wasm_v128_store(out + (i + r) * m + j, s[r][0]);
        wasm_v128_store(out + (i + r) * m + j + 4, s[r][1]);
      }
    }
    for (; j < m; j++)
      for (int r = 0; r < rows; r++) {
        float t = 0;
        const float *ar = a + (i + r) * k;
        for (int p = 0; p < k; p++) t += ar[p] * b[p * m + j];
        out[(i + r) * m + j] += t;
      }
  }
}

// o[i] += v * x[i], kanavakohtaisten suotimien sisin silmukka.
__attribute__((export_name("axpy"))) void axpy(float v, const float *x, float *o, int n) {
  v128_t s = wasm_f32x4_splat(v);
  int i = 0;
  for (; i + 4 <= n; i += 4) wasm_v128_store(o + i, wasm_f32x4_add(wasm_v128_load(o + i), wasm_f32x4_mul(s, wasm_v128_load(x + i))));
  for (; i < n; i++) o[i] += v * x[i];
}
