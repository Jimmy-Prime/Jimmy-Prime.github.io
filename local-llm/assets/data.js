// 每款的第一項設定供比較表和 SSD 合計使用。檔案取自各 repo 的 safetensors，
// 以十進位 GB 記錄。residentGiB 只在引擎載入後的大小與檔案不同時指定。
// 跑分為 M5 Ultra 512GB 的個別紀錄，依序是輸入 token 數、prefill 和 decode (tok/s)。
window.PLAN = {
  budgetGiB: 480,
  tightGiB: 32,
  models: [
    {
      id: 'ds', name: 'DeepSeek V4.1 Flash 1214', params: '763B',
      vals: 44.95, tbench: 56.97, vibe: 72.93,
      kvBytes: 3200, fixedGiB: 0.005, actGiB: 18, cacheGiB: 64,
      formula: 'CSA2 共用壓縮後的 KV。依全域層、壓縮池與索引平均估算，另計滑動視窗。',
      variants: [
        {
          label: 'oQ4e-ngram-mtp · SSD', fileGB: 511.908, offloadGB: 202.758,
          repo: 'mlx-community/DeepSeek-V4.1-Flash-1214-oQ4e-ngram-mtp',
          note: '保留原始 MXFP8 Engram，DSpark 已含在權重內。',
          run: {
            id: 'wwx8nxcj', setup: '0.8.5，CED、MTP 開，A8 關。紀錄中的 SSD 卸載設定為關',
            rows: [[1024, 521.2, 55.2], [4096, 1932, 94.6], [16384, 2916, 73.2], [65536, 3681, 86.5], [131072, 4101, 88.5]],
          },
          // Engram 在 SSD 的模型卡實測，與上述社群跑分分開。
          cardSample: { tokens: 183589, rate: 3950 },
        },
        {
          label: 'oQ4e-mtp · SSD', fileGB: 432.034, offloadGB: 122.884,
          repo: 'mlx-community/DeepSeek-V4.1-Flash-1214-oQ4e-mtp',
          note: 'Engram 改用 4-bit，節省約 80 GB 儲存空間。',
          run: {
            id: 'pp420d10', setup: '0.8.7，CED、MTP、A8 和 SSD 卸載都開啟',
            rows: [[1024, 291.5, 52.9], [4096, 1623, 95.6], [65536, 4154, 80.9], [131072, 4372, 85.7], [200000, 4178, 89.5]],
          },
        },
        {
          label: 'oQ4e-mtp · 全放 RAM', fileGB: 432.034,
          repo: 'mlx-community/DeepSeek-V4.1-Flash-1214-oQ4e-mtp',
          note: '4-bit Engram 全部常駐，留給提示快取的空間較少。',
          run: {
            id: 'tr1qkqoh', setup: '0.8.8，CED、MTP 開，A8 和 SSD 卸載關閉',
            rows: [[4096, 1715, 82.8], [8192, 2845, 76.1], [32768, 3971, 82.4], [131072, 4041, 79.6]],
          },
        },
      ],
    },
    {
      id: 'glm', name: 'GLM-5.3-Flash', params: '320B',
      vals: 37.37, tbench: 36.97, vibe: 19.42,
      kvBytes: 11968, fixedGiB: 0.14, actGiB: 20, cacheGiB: 64,
      formula: '11 層稀疏注意力 ×（512 維 latent ＋ 128 維索引 ÷ 4）× 2 bytes。34 層線性注意力另計固定狀態。',
      formulaUrl: 'https://github.com/jundot/omlx/blob/v0.8.8/omlx/memory_monitor.py#L1477-L1487',
      variants: [
        {
          label: '官方 FP8', fileGB: 328.337,
          repo: 'zai-org/GLM-5.3-Flash',
          note: '依 62 個權重檔合計。預留量包含載入時的格式轉換。',
          run: {
            id: '12buu9lw', peakGiB: 327.1, setup: '0.8.0rc1，FP8，MTP 開',
            rows: [[4096, 2032, 40.8], [16384, 2080, 80.9], [65536, 2039, 49.6], [131072, 2006, 85.5], [200000, 1951, 37.7]],
          },
        },
      ],
    },
    {
      id: 'mm', name: 'MiniMax M3.1 Flash', params: '428B',
      vals: 25.76, tbench: null, vibe: 57.27,
      kvBytes: 138240, fixedGiB: 0.04, actGiB: 15, cacheGiB: 48,
      formula: '60 層 ×（K/V 兩份 × 4 個頭 × 128 維 ＋ 128 維索引）× 2 bytes。稀疏注意力仍須儲存完整的 K/V。',
      variants: [
        {
          label: '官方 NVFP4', fileGB: 252.418,
          repo: 'MiniMaxAI/MiniMax-M3.1-Flash',
          note: '包含約 2.3 GB 的 DSpark 權重。',
          scenario: [900, 1250],
        },
        {
          label: 'oQ4e-mtp', fileGB: 248.772,
          repo: 'mlx-community/MiniMax-M3.1-Flash-oQ4e-mtp',
          note: '含 DSpark，與官方版本的檔案大小相近。',
        },
      ],
    },
    {
      id: 'nc', name: 'Mistral 5 Flash Preview', params: '422B',
      vals: null, tbench: null, vibe: null,
      kvBytes: 15360, fixedGiB: 0.04, actGiB: 14, cacheGiB: 64,
      formula: 'NemoChonk 的 12 層 DSA 各需 1,024 bytes 的 K/V 與 256 bytes 的索引。線性注意力另計固定狀態。',
      variants: [
        {
          label: 'oQ4e-mtp · 精簡載入', fileGB: 242.878, residentGiB: 197,
          repo: 'mlx-community/NemoChonk-Flash-422B-A24B-Preview-oQ4e-mtp',
          note: 'oMLX 0.8.8 載入 NemoChonk 時略過全零通道，常駐量按發行說明估算。',
          noteUrl: 'https://github.com/jundot/omlx/releases/tag/v0.8.8',
          run: {
            id: 'dq2l08j3', setup: '0.8.8，NemoChonk oQ4e-mtp，MTP 關',
            rows: [[1024, 1346, 32.7], [4096, 1743, 32.1], [65536, 1741, 31.5], [131072, 1695, 31.0], [200000, 1657, 30.3]],
          },
        },
        {
          label: 'oQ4e-mtp · 完整載入', fileGB: 242.878,
          repo: 'mlx-community/NemoChonk-Flash-422B-A24B-Preview-oQ4e-mtp',
          note: '同一份 NemoChonk 權重，依完整檔案大小換算。',
        },
        {
          label: '官方 MXFP4', fileGB: 258.266,
          repo: 'mistralai/NemoChonk-Flash-422B-A24B-Preview',
          note: '依原始檔案大小換算，含視覺編碼器和 MTP。',
        },
      ],
    },
    {
      id: 'ernie', name: 'ERNIE 5.5 Flash Preview', params: '280B',
      vals: null, tbench: null, vibe: null,
      kvBytes: 8744, fixedGiB: 0.005, actGiB: 12, cacheGiB: 64,
      formula: '6 層 MLA-DSA 合計 8,448 bytes，加上 37 層 HCA 壓縮池平均 296 bytes。滑動視窗另計。',
      variants: [
        {
          label: '官方 W4A8', fileGB: 165.905,
          repo: 'baidu/ERNIE-5.5-Flash-Preview',
          note: '路由專家使用 MXFP4，含 DSpark。',
          run: {
            id: 'rz3w0tj1', setup: '0.8.5，MTP 關，未註明量化版本', referenceOnly: true,
            rows: [[1024, 1179, 44.7], [4096, 1946, 42.3], [131072, 1902, 39.5]],
          },
        },
        {
          label: '官方 FP8', fileGB: 301.870,
          repo: 'baidu/ERNIE-5.5-Flash-Preview-FP8',
          note: '路由專家也採 FP8。檔案增幅無法直接換算每個 token 要讀的資料量。',
        },
      ],
    },
  ],
};
