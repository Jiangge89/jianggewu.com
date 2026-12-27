---
title: "行情系统与 K 线系统完整学习指南"
lang: zh-CN
description: "从交易产品、行情术语和 K 线计算，到 Kafka 流式架构、数据正确性、六阶段实践项目与入职清单。"
date: 2026-12-27
tags: [Market Data, Kline, Kafka, Java, System Design]
---

[打开网页交互版：K 线逐笔计算、写放大实验与入职清单](/blog-assets/tech/market-data-kline-guide.html)

2026-12-27 · Market Data System · Java / Spring Boot / Kafka

你现在做的行情系统（Market Data System），其实是交易所最核心的基础设施之一。它不像撮合引擎（Matching Engine）那样直接决定交易是否成交，但它负责将交易所内部发生的交易行为，转化为用户、交易机器人、量化系统以及其他下游服务能够理解和消费的数据。

结合你之前做分布式系统、中间件、缓存和存储的经验，我觉得你需要重点补充的是**交易领域知识、金融数据语义、实时流式计算，以及金融场景下的数据正确性**。很多底层技术问题其实与你过去解决过的问题是相通的。

下面按照交易产品与金融基础、行情术语、K 线计算原理、整体架构、核心技术课题、从零构建学习项目、入职 Checklist 和学习资料展开。

这里先以通用中心化加密货币交易所（CEX）为背景，不假定你们公司内部的具体实现。

## 一、交易产品与金融基础概念

### 1. 币对（Trading Pair）

例如 BTC/USDT。

| BTC | / | USDT |
|---|---|---|
| Base Currency |  | Quote Currency |
| 基础货币 / 交易标的 |  | 计价货币 |

假设当前价格为 **95,000 USDT**，购买 1 BTC 需要支付 95,000 USDT。

行情系统通常以 Instrument（交易标的）作为数据隔离和计算的基本维度。

但是币对和 Instrument 并不完全等价。同样是 BTC/USDT，可以存在多个不同的交易产品。

| Instrument ID 示例 | 产品类型 |
|---|---|
| BTC-USDT | 现货 |
| ETH-USDT | 现货 |
| BTC-USDT-SWAP | USDT 本位永续合约 |
| BTC-USD-SWAP | 币本位永续合约 |
| BTC-USD-270326 | 指定日期到期的交割合约 |

这些 Instrument 通常拥有独立的订单簿、成交记录、Ticker 和 K 线。

### 2. 现货、期货、交割、永续

**现货（Spot）**：直接买卖资产。花费 USDT 买入 BTC，成交后实际持有 BTC，没有合约到期日。

**期货（Futures）**：买卖的是合约，而不是直接买卖标的资产。可以做多、做空，通常支持杠杆。传统期货一般具有到期日。

**交割合约（Expiry Futures / Delivery Futures）**：有明确的到期时间，到期时按照规定的结算价格进行交割或结算。加密货币交易所的交割合约通常不需要实际交付 BTC，而是按照合约规则结算盈亏。

**永续合约（Perpetual Swap）**：没有到期日的衍生品合约。通过资金费率等机制，使合约价格尽量接近现货市场价格。

| 对比维度 | 现货 | 交割合约 | 永续合约 |
|---|---|---|---|
| 直接持有资产 | 是 | 否 | 否 |
| 到期时间 | 无 | 有 | 无 |
| 做空 | 通常需借币 | 支持 | 支持 |
| 杠杆 | 普通现货无 | 支持 | 支持 |
| 资金费率 | 无 | 通常无 | 有 |
| 独立 K 线 | 有 | 有 | 有 |

### 3. 衍生品相关的价格

对于行情系统，这几个价格尤其重要，因为一个 Instrument 可能存在多套 K 线。

| 英文 | 中文 | 含义 |
|---|---|---|
| Last Price | 最新成交价 | 最近一笔实际成交的价格 |
| Index Price | 指数价格 | 根据多个现货市场价格计算的参考价格 |
| Mark Price | 标记价格 | 用于风险管理、未实现盈亏及强平判断等场景的参考价格 |
| Settlement Price | 结算价格 | 按照规定用于合约结算的价格 |
| Liquidation Price | 强平价格 | 仓位可能触发强制平仓的价格水平 |
| Funding Rate | 资金费率 | 永续合约多空双方之间定期交换资金的费率 |
| Open Interest（OI） | 未平仓量 | 尚未平仓的合约总量 |

因此，行情系统可能需要维护：

- Trade Kline：成交价 K 线
- Mark Price Kline：标记价格 K 线
- Index Price Kline：指数价格 K 线

这三种 K 线的数据源和计算规则可能不同，不能简单混用。

## 二、行情系统常见术语

### 1. Order、Trade、Tick、Ticker

这是最容易混淆的几个词。

| 术语 | 中文 | 含义 |
|---|---|---|
| Order | 订单 | 用户提交的买卖请求 |
| Trade | 成交 | 买卖订单撮合成功产生的交易记录 |
| Fill | 成交明细 | 从某个订单或用户角度看到的成交结果 |
| Tick | 逐笔行情 / 行情更新 | 一次细粒度行情事件，具体含义取决于数据源 |
| Ticker | 行情快照 | 最新价、买一卖一、24h 涨跌幅、成交量等汇总信息 |
| Order Book | 订单簿 | 当前尚未成交的买卖订单或聚合档位 |
| Depth | 市场深度 | 不同价格档位上的挂单数量 |
| Snapshot | 快照 | 某一时刻的完整或指定范围的数据状态 |
| Delta | 增量 | 相对于之前状态发生的变化 |
| Sequence ID | 序列号 | 用于判断事件顺序、重复及缺失 |
| Trade ID | 成交 ID | 一笔成交的唯一标识，唯一范围取决于平台 |

#### Tick 和 Ticker 的区别

假设 BTC-USDT 连续发生三笔成交（Trade Tick Stream）：

| 时间 | 成交价格 | 数量 |
|---|---:|---:|
| 10:00:01 | 95,000 | 0.1 |
| 10:00:02 | 95,010 | 0.3 |
| 10:00:03 | 95,020 | 0.2 |

Ticker Snapshot（示例）：

| BTC-USDT | 值 |
|---|---:|
| Last Price | 95,020 |
| 24h High | 96,000 |
| 24h Low | 93,000 |
| Best Bid | 95,019 |
| Best Ask | 95,021 |

Tick 更接近一个事件，Ticker 更接近一个聚合后的状态。

另外两个容易混淆的词：

- **Tick Size**：最小价格变动单位，例如价格只能按照 0.01 递增。
- **Lot Size**：交易数量的最小变动单位，例如数量只能按照 0.001 BTC 递增。

### 2. 买一、卖一、订单簿

BTC-USDT Order Book 示例：

| 价格 USDT | 数量 BTC | 档位 |
|---:|---:|---|
| 95,005 | 2.3 | 卖五 |
| 95,004 | 1.8 | 卖四 |
| 95,003 | 3.2 | 卖三 |
| 95,002 | 1.2 | 卖二 |
| 95,001 | 0.8 | 卖一 |
| **95,000** | | **最新成交价；Spread: 2 USDT** |
| 94,999 | 1.2 | 买一 |
| 94,998 | 2.8 | 买二 |
| 94,997 | 1.9 | 买三 |
| 94,996 | 3.5 | 买四 |
| 94,995 | 2.4 | 买五 |

| 术语 | 中文 | 示例 |
|---|---|---:|
| Bid | 买价 | 94,999 |
| Ask | 卖价 | 95,001 |
| Best Bid | 买一，最高挂单买价 | 94,999 |
| Best Ask | 卖一，最低挂单卖价 | 95,001 |
| Spread | 买卖价差 | 2 |
| Mid Price | 买卖中间价 | 95,000 |
| Last Price | 最新成交价 | 95,000 |
| BBO | Best Bid and Offer | 买一和卖一 |
| L1 Market Data | 一级行情 | 通常为最优买卖报价等 |
| L2 Market Data | 二级行情 | 多档价格聚合后的订单簿 |
| L3 Market Data | 三级行情 | 订单级别的详细数据 |

特别注意：**订单簿变化不代表发生了成交。**

用户挂单、撤单都可能改变买一卖一，但是普通成交价 K 线不应该因此更新。

### 3. Maker、Taker

Maker（挂单方）：提供流动性，订单进入订单簿等待成交。

Taker（吃单方）：消耗流动性，订单与订单簿中的已有订单成交。

一个 Trade 可能包含以下字段：

```java
class Trade {
    String instrumentId;
    String tradeId;
    long sequenceId;
    long timestamp;
    BigDecimal price;
    BigDecimal quantity;
    Side takerSide;
}
```

`takerSide` 可以用于统计主动买入量、主动卖出量、买卖力量等指标。

需要注意，`side` 字段在不同数据源中可能表示 Maker 或 Taker 的方向，接入时必须确认语义。

## 三、K 线相关概念与计算原理

### 1. K 线（Candlestick / Candle / Kline）

K 线本质上是将一段时间内的价格事件压缩成一组统计数据。

<!-- VISUAL:CANDLE -->
```text
       High                 High
         │                   │
       ┌─┴─┐ Close         ┌─┴─┐ Open
       │   │               │   │
       └─┬─┘ Open          └─┬─┘ Close
         │                   │
        Low                 Low
       阳线                 阴线
```

绿色表示上涨、红色表示下跌；部分市场采用相反的配色。

通常用 OHLCV 表示 K 线的核心数据。

| 字段 | 英文 | 含义 |
|---|---|---|
| O | Open | 周期内第一笔成交价格 |
| H | High | 周期内最高成交价格 |
| L | Low | 周期内最低成交价格 |
| C | Close | 周期内最后一笔成交价格 |
| V | Volume | 周期内累计成交量 |
| Turnover | Turnover | 周期内累计成交额 |
| Count | Trade Count | 周期内成交笔数 |
| Bar | Interval | K 线时间周期 |
| Ts | Timestamp | 通常表示 K 线起始时间 |
| Confirm | Confirmation | K 线是否已经完成 |

### 2. K 线是如何计算出来的？

假设我们要计算 10:00:00 至 10:01:00 的一分钟 K 线。

下面是实时 K 线计算模拟使用的五笔成交，逐笔推进可以观察 K 线的形成过程。

<!-- VISUAL:SIMULATOR -->
| 成交时间 | 价格 | 数量 | 累计 O | H | L | C | 累计 V |
|---|---:|---:|---:|---:|---:|---:|---:|
| 10:00:03 | 100 | 2 | 100 | 100 | 100 | 100 | 2 |
| 10:00:10 | 105 | 1 | 100 | 105 | 100 | 105 | 3 |
| 10:00:21 | 98 | 3 | 100 | 105 | 98 | 98 | 6 |
| 10:00:35 | 108 | 2 | 100 | 108 | 98 | 108 | 8 |
| 10:00:52 | 103 | 1 | 100 | 108 | 98 | 103 | 9 |

最终 Open=100，High=108，Low=98，Close=103，Volume=9 BTC，Turnover=918 USDT，Trade Count=5（Active）。

对于有序且不重复的成交事件，计算逻辑其实非常简单：

```java
void onTrade(Trade trade) {
    if (tradeCount == 0) {
        open = trade.price;
        high = trade.price;
        low = trade.price;
    }

    high = high.max(trade.price);
    low = low.min(trade.price);
    close = trade.price;

    volume = volume.add(trade.quantity);
    turnover = turnover.add(
        trade.price.multiply(trade.quantity)
    );

    tradeCount++;
}
```

这段代码可能就是整个 K 线系统中最简单的部分。

真正困难的是：如何保证传递给这个函数的 Trade 是完整的、不重复的、顺序正确的，以及系统故障恢复之后计算结果仍然一致。

### 3. Active Kline（激活 K 线）

也叫：

- Current Kline
- Running Kline
- Unclosed Candle
- In-progress Candle

通常指当前尚未结束、正在实时更新的 K 线。

<!-- VISUAL:ACTIVE -->
```text
10:00   10:01   10:02   10:03   10:04
  ▆       ▅       ▇       ▆       ▅
  └───────── Closed Klines ─────┘  Active
```

Closed Kline：已完成，通常不再变化。Active Kline：未完成，持续实时更新。

例如当前时间是 10:04:35：

- 10:03 的一分钟 K 线已经完成。
- 10:04 的一分钟 K 线处于 Active 状态。
- 新的成交会不断更新 10:04 K 线。
- 10:05 到来后，系统按照关窗规则完成上一根 K 线，并进入下一个周期。

公开行情 API 中经常通过 `confirm` 字段区分：

```text
confirm = 0  // 未完成
confirm = 1  // 已完成
```

但你们内部的“激活 K 线”也可能特指某种状态初始化或生命周期管理机制，需要结合内部代码确认。

### 4. K 线周期（Interval / Granularity）

常见周期包括：

| 类型 | 周期 |
|---|---|
| 秒级 | 1s、5s、15s、30s |
| 分钟级 | 1m、3m、5m、15m、30m |
| 小时级 | 1H、2H、4H、6H、12H |
| 天级 | 1D、3D |
| 周级 | 1W |
| 月级 | 1M、3M |

同一笔 Trade 可能同时影响十几种不同周期的 K 线。

Trade Event：10:03:25（假设所有周期使用 UTC 时间边界）：

| 1m | 5m | 15m |
|---|---|---|
| 10:03 开始 | 10:00 开始 | 10:00 开始 |
| **1H** | **4H** | **1D** |
| 10:00 开始 | 08:00 开始 | 00:00 开始 |

这里有一个很重要的概念：**Time Bucket（时间桶）**。

对于固定长度、以 Unix Epoch 为基准对齐的周期，可以使用：

```java
long bucketStart =
    timestamp / intervalMillis * intervalMillis;
```

例如：

```text
Trade Time:  10:03:25
1m Bucket:   10:03:00
5m Bucket:   10:00:00
15m Bucket:  10:00:00
```

但是对于月 K 线、周 K 线、指定时区的日 K 线，不能全部简单地使用这个公式，需要使用日历和时区规则。

### 5. 其他重要行情指标

| 英文 | 中文 | 计算或含义 |
|---|---|---|
| 24h High | 24 小时最高价 | 最近24小时最高成交价 |
| 24h Low | 24 小时最低价 | 最近24小时最低成交价 |
| Price Change | 价格变化 | 最新价减去参考价格 |
| Change Rate | 涨跌幅 | 价格变化除以参考价格 |
| VWAP | 成交量加权平均价 | 总成交额 / 总成交量 |
| MA | 移动平均线 | 最近 N 根 K 线价格的平均值 |
| EMA | 指数移动平均线 | 对近期价格赋予更高权重 |
| MACD | 指数平滑异同移动平均线 | 基于不同周期 EMA 计算 |
| RSI | 相对强弱指标 | 衡量近期价格涨跌强度 |
| Bollinger Bands | 布林带 | 移动平均值及标准差构成的区间 |
| Taker Buy Volume | 主动买入量 | Taker 为买方的成交量 |
| Taker Sell Volume | 主动卖出量 | Taker 为卖方的成交量 |

特别需要区分：

**24h Ticker 并不等于 1D Kline。**

<!-- VISUAL:WINDOW -->
```text
1D Kline：固定窗口
昨天 00:00        今天 00:00        明天 00:00
|-----------------|-----------------|

24h Ticker：滚动窗口
          |-----------------|
          [ 最近 24 小时 ]  Now
```

日 K 线按固定时间边界计算；滚动 24h 行情的窗口随当前时间移动。

从技术角度看，这分别属于 Tumbling Window（固定、互不重叠的窗口）和 Sliding/Rolling Window（滑动窗口）问题。

## 四、交易所行情系统整体架构

以下是一个典型的逻辑架构，不代表任何特定交易所的实际内部实现。

<!-- VISUAL:ARCH -->
```mermaid
flowchart TD
    M["Matching Engine · 撮合引擎"] --> T["Trade Stream · 逐笔成交"]
    M --> O["Order Book Stream · 订单簿增量"]
    T --> K["Kafka / Event Bus · Partition · Sequence · Replay"]
    O --> K
    K --> C["Kline Engine · OHLCV"]
    K --> I["Ticker Engine · 24h 行情"]
    K --> D["Depth Engine · 订单簿深度"]
    C --> R["Redis / Local Cache · 实时行情状态"]
    I --> R
    D --> R
    C --> H["Historical Storage · 历史 K 线 / 成交"]
    I --> H
    D --> H
    R --> A["REST API · 历史查询 / 快照"]
    H --> A
    R --> W["WebSocket · 实时订阅推送"]
    A --> U["App / Web / Trading Bot / Internal Services"]
    W --> U
```

除此之外，Index Price 和 Mark Price 通常也会有自己的计算模块和数据流，再接入相应的 K 线计算服务。

从职责上可以将整个系统分成四个平面：

| 平面 | 职责 |
|---|---|
| Ingestion | 数据接入、标准化、校验 |
| Computation | 实时聚合、K 线、Ticker、指标 |
| Storage | 状态保存、历史数据、恢复 |
| Distribution | REST 查询、WebSocket 推送 |

## 五、K 线系统最重要的技术课题

这部分是我认为你工作中最值得深入研究的内容。我按照金融数据正确性优先、性能其次的原则排列。

| 技术课题 | 重要性（5 分满分） |
|---|---:|
| 数据正确性与一致性 | 5 |
| 故障恢复与数据重放 | 5 |
| 事件顺序、去重与丢失 | 5 |
| 时间窗口与边界处理 | 5 |
| 多周期聚合 | 4 |
| 低延迟与高吞吐 | 4 |
| 历史存储与查询 | 4 |
| 实时行情分发 | 4 |
| 数据校验与可观测性 | 5 |

重要性为针对 K 线计算系统的主观工程优先级，不是行业统计数据。

### 课题一：事件乱序（Out-of-order Events）

假设真实的成交顺序是：

| Trade ID | Event Time | Price |
|---|---|---:|
| 1001 | 10:00:01 | 100 |
| 1002 | 10:00:02 | 105 |
| 1003 | 10:00:03 | 103 |

但计算服务收到的顺序却是：

```text
1001 → 1003 → 1002
```

如果直接按照收到事件的顺序计算，Close 就会错误地变成 105，而不是 103。

**常见技术解决方案：**

首先，在 Kafka 中按照 `instrumentId` 进行 Partition，使同一个 Instrument 的事件尽可能进入同一个 Partition。

其次，使用撮合引擎提供的 Sequence ID 或其他权威排序字段判断成交顺序。

最后，K 线内部除了 OHLCV，还可以保存：

```java
long firstTradeSequence;
long lastTradeSequence;
```

更新 Open 和 Close 时，根据真实成交顺序而不是到达顺序进行判断。

```java
if (trade.sequenceId < firstTradeSequence) {
    open = trade.price;
    firstTradeSequence = trade.sequenceId;
}

if (trade.sequenceId > lastTradeSequence) {
    close = trade.price;
    lastTradeSequence = trade.sequenceId;
}
```

这里假设 sequence 能够代表该 Instrument 的权威成交顺序，并且已经正确初始化。

需要注意：Kafka 只保证 Partition 内日志的顺序，并不自动保证多个 Producer 写入的顺序等于业务事件的真实顺序。

### 课题二：重复消费与幂等性（Idempotency）

Kafka 消费者发生重启、Rebalance 或 Offset 提交失败时，可能重复消费一笔 Trade。

假设：

```text
Trade 1001: price=100, quantity=2
Trade 1001: price=100, quantity=2
```

High 和 Low 不受影响，但 Volume 会从 2 错误地变成 4。

| K 线字段 | 重复计算的影响 |
|---|---|
| High | 通常无影响 |
| Low | 通常无影响 |
| Open | 取决于排序逻辑 |
| Close | 取决于排序逻辑 |
| Volume | 错误累加 |
| Turnover | 错误累加 |
| Trade Count | 错误累加 |

**常见解决方案：**

使用 Trade ID 去重，或者在严格有序的事件流中保存 Last Processed Sequence。

```java
if (trade.sequenceId <= lastProcessedSequence) {
    return;
}
```

但这种做法有前提：不能存在尚未处理的低序列号事件。如果允许乱序，直接丢弃低 Sequence 的消息可能导致数据丢失。

更完整的方案包括持久化去重状态、Kafka Transactions、Flink Checkpoint、幂等 Upsert 等。

这里最重要的认知是：

> Exactly-once 不只是 Kafka 消息消费一次，而是最终业务状态只受到一次有效影响。

### 课题三：数据丢失与 Gap Detection

例如收到以下序列：

<!-- VISUAL:GAP -->
```text
1001 ✓   1002 ✓   1003 ✗   1004 ✓   1005 ✓
                    Sequence 1003 Missing
                              ↓
                        Gap Detection
                              ↓
                       Replay / Backfill
                              ↓
                   Recalculate Affected Klines
```

行情系统不能因为缺失一笔成交，就默默生成错误的 K 线。

通常需要：

- 检测 Sequence Gap，前提是上游序列具有连续性保证。
- 从 Kafka、原始成交日志或权威 Trade Store 中恢复缺失数据。
- 暂存后续事件，或者标记当前 K 线为待修复状态。
- 重新计算受影响的 K 线。
- 对下游发布修正结果。

相关术语包括 Gap Detection、Backfill、Replay、Reconciliation、Data Repair。

这类能力往往比单纯的服务高可用更加重要。服务没有宕机，并不代表数据没有出错。

### 课题四：时间窗口与迟到事件（Late Events）

这里涉及三个非常重要的时间概念。

| 英文 | 含义 |
|---|---|
| Event Time | 交易实际发生的时间 |
| Ingestion Time | 消息进入数据系统的时间 |
| Processing Time | 计算服务处理消息的时间 |

假设：

```text
Event Time:      10:00:59.900
Ingestion Time:  10:01:00.050
Processing Time: 10:01:00.100
```

这笔 Trade 应该属于 10:00 的 K 线，而不是 10:01。

<!-- VISUAL:LATE -->
```text
      10:00 Kline         │       10:01 Kline
 Event Time 10:00:59.900  │ Processing Time 10:01:00.100
              ●           │ ●
              ◀─────────────┘
               归入上一时间窗口
```

常见技术方案：

| 方案 | 作用 |
|---|---|
| Event Time Window | 根据事件发生时间分桶 |
| Watermark | 判断事件时间进度 |
| Allowed Lateness | 允许一定范围内的迟到事件 |
| Reorder Buffer | 暂存并重排事件 |
| Correction Event | 发布已完成 K 线的修正版本 |
| Version Control | 防止旧结果覆盖新结果 |

这里存在一个非常典型的 Trade-off：

等待时间越长，K 线越有可能完整，但最终确认的延迟越高。

交易所通常需要在实时展示、窗口确认和后续数据修复之间设计明确的语义，而不是简单地等待所有事件到齐。

### 课题五：多周期 K 线聚合（Multi-interval Aggregation）

这是 K 线系统很有意思的架构设计问题。

#### 方案 A：每笔 Trade 更新所有周期

```mermaid
flowchart TD
  T["Trade Event"] --> A["1m"]
  T --> B["5m"]
  T --> C["15m"]
  T --> D["1H"]
  T --> E["4H"]
  T --> F["1D"]
  T --> G["1W"]
  T --> H["1M"]
```

每笔成交直接更新所有周期的聚合状态。

优点是实时性好、逻辑直接。缺点是计算放大和状态更新放大。

#### 方案 B：基于小周期 K 线聚合大周期

```mermaid
flowchart TD
  T["Trade Event"] --> M["1m Kline"]
  M --> B["5m"]
  M --> C["15m"]
  M --> D["1H"]
  M --> E["4H"]
  M --> F["1D"]
  M --> G["1W"]
```

使用小周期聚合结果计算大周期。

例如，将五根 1m K 线合并成一根 5m K 线：

- O = 第一根 K 线的 Open
- H = max(H₁, H₂, …, H₅)
- L = min(L₁, L₂, …, L₅)
- C = 最后一根 K 线的 Close
- V = V₁ + V₂ + … + V₅

这种方案要求子窗口完整、边界对齐，并且对空窗口采用一致的价格语义。

一个很大的陷阱是，如果上游不断发送 Active 1m Kline 的完整快照：

```text
1m Kline Update 1: Volume = 10
1m Kline Update 2: Volume = 15
1m Kline Update 3: Volume = 20
```

5m K 线不能直接把它们累加成 45，真实贡献只有 20。

需要使用增量计算、子窗口状态替换，或者基于子窗口重新聚合。

#### 两种方案对比

| 维度 | 直接计算 | 分层聚合 |
|---|---|---|
| 实时性 | 高 | 取决于更新频率 |
| 计算放大 | 较高 | 可以降低 |
| 数据依赖 | 原始 Trade | 小周期 K 线 |
| 数据修复 | 各周期分别处理 | 需要传播修正 |
| 实现复杂度 | 相对低 | 相对高 |
| 数据一致性 | 需要校验 | 有利于统一聚合口径 |

实际系统也可以采用 Hybrid Architecture（混合架构），实时计算 Active Kline，历史 K 线则通过基础周期聚合、重算和校验。

### 课题六：没有成交时怎么办？（Empty Kline）

这是非常典型的边界问题。

假设某个冷门币对：

```text
10:00  Close = 100
10:01  No Trade
10:02  No Trade
10:03  Trade Price = 105
```

10:01 和 10:02 的 K 线应该是什么？

一种常见的连续 K 线规则是使用上一根 K 线的收盘价填充。

<!-- VISUAL:EMPTY -->
```text
105                              ━
100      ▇       ━       ━
        10:00   10:01   10:02   10:03
                Empty   Empty
```

中间两根为零成交量的填充 K 线；10:03 假设只有一笔 105 的成交。

```text
Open  = Previous Close
High  = Previous Close
Low   = Previous Close
Close = Previous Close
Volume = 0
Turnover = 0
Trade Count = 0
```

相关术语有 Empty Candle、Synthetic Candle、Gap Filling、Forward Fill。

但不同交易所也可能选择不生成空 K 线。

这里还有几个需要特别处理的业务场景：

- 新币上市，尚未产生第一笔成交。
- 币对暂停交易。
- 合约到期或币对下架。
- 服务异常导致没有收到成交，但实际上存在成交。
- 上一根 K 线被修正后，后续填充 K 线是否也需要修正。

**没有成交和没有收到成交，是两件完全不同的事情。**

### 课题七：故障恢复（Recovery & Replay）

假设 Kline Engine 在 10:00:45 宕机，内存中保存的 Active Kline 丢失。

服务重启后，如何恢复到正确状态？

<!-- VISUAL:REPLAY -->
```text
1001 1002 1003 [1004] 1005 1006 1007 [1008] 1009 1010
                  │                      │
              Checkpoint               Crash
              Offset 1004             Offset 1008
                  └──────── Restore + Replay ────────▶
```

恢复最近一次一致性快照，然后从对应的 Offset 继续重放。

典型的方案是 Snapshot + Replay。

Snapshot 中保存：

```java
class KlineCheckpoint {
    Map<KlineKey, KlineState> activeKlines;

    Map<Integer, Long> kafkaOffsets;

    Map<String, Long> lastSequences;
}
```

恢复时加载 Snapshot，然后从与 Snapshot 对应的 Kafka Offset 开始重放事件。

真正困难的地方是：

**如何保证业务状态与 Kafka Offset 是一致的？**

如果状态已经持久化，但 Offset 没有提交，会发生重复计算。

如果 Offset 已经提交，但状态没有持久化，会发生数据丢失。

这也是为什么流计算框架会提供 Checkpoint、State Backend、Transactional Sink 等机制。

你过去做对象存储控制面、数据迁移和分布式缓存时积累的一致性经验，在这里会非常有用。

### 课题八：高吞吐、低延迟与热点问题

假设系统每秒收到 100,000 笔 Trade，每笔 Trade 更新 15 种周期的 K 线。

<!-- VISUAL:AMPLIFICATION -->
计算放大模拟：100,000 TPS × 15 种周期 = **1,500,000 次逻辑 K 线状态更新/秒**。假设每笔成交直接更新所有周期，不考虑合并与批处理。（原模拟器可调每秒成交事件 10,000–500,000 和周期数量 1–30。）

通常需要考虑：

| 技术问题 | 常见方案 |
|---|---|
| Instrument 之间的并行 | Kafka Partition / Sharding |
| 同一 Instrument 的并发 | Single Writer / Actor Model |
| 锁竞争 | 分区线程、线程私有状态 |
| 热门币对热点 | 热点隔离、批处理、可合并的局部聚合 |
| GC 压力 | 减少对象分配、优化数据结构 |
| 写入放大 | Batch Write、Coalescing |
| 下游消费速度不足 | Backpressure、有界队列 |
| 网络开销 | 批量消息、二进制序列化 |
| 推送频率过高 | Throttling、Conflation |

对于 Java 系统，你可能会接触到 Kafka Consumer、Disruptor、Ring Buffer、Netty、RocksDB、Flink、Agrona 等技术。

我尤其建议你研究 **Single Writer Principle（单写者原则）**。

对于同一个 Instrument 的可变状态，由一个逻辑执行单元负责更新，通常比多个线程同时竞争一把锁更加容易保证正确性。

```mermaid
flowchart LR
  P0["Partition 0 · BTC-USDT"] --> W0["Worker 0"] --> S0["Kline State"]
  P1["Partition 1 · ETH-USDT"] --> W1["Worker 1"] --> S1["Kline State"]
  P2["Partition 2 · SOL-USDT"] --> W2["Worker 2"] --> S2["Kline State"]
```

不同 Instrument 并行处理，同一 Instrument 的状态串行更新。

当然，单写者也可能成为热门 Instrument 的吞吐瓶颈。进一步拆分时，需要确保局部聚合结果能够按照权威成交顺序正确合并。

### 课题九：金融数据精度（Precision）

金融系统不能随意使用 `float` 或 `double` 来计算价格、数量和成交额。

例如 Java：

```java
System.out.println(0.1 + 0.2);

// 0.30000000000000004
```

常见方案有两种。

| 方案 | 优点 | 缺点 |
|---|---|---|
| BigDecimal | 精确、易理解 | 对象分配和计算成本较高 |
| Fixed-point Integer | 性能高、减少 GC | 需要管理 Scale 和溢出 |

Fixed-point 示例：

```text
Scale = 8

Price = 95.12345678

Internal Value = 9512345678
```

实际存储一个整数，通过 Scale 恢复原始价格。

不过需要特别注意：

价格乘以数量时，Scale 会发生变化，而且两个 `long` 相乘可能溢出。

此外，现货的成交量可能以 BTC 表示，而合约的成交量可能以合约张数表示。合约面值、线性合约、反向合约等因素都会影响成交额的计算。

不能假设所有产品的 Volume 和 Turnover 都具有完全相同的业务语义。

### 课题十：历史数据存储与查询

历史 K 线通常是典型的 Time Series Data（时序数据）。

主要查询模式是：

```text
instrumentId = BTC-USDT
priceType    = TRADE
interval     = 1m
startTime    = ...
endTime      = ...
limit        = 300
```

一个常见的逻辑主键设计是：

```sql
PRIMARY KEY (
    instrument_id,
    price_type,
    interval_type,
    bucket_start_time
)
```

不同存储技术适合不同场景：

| 存储 | 常见用途 |
|---|---|
| Local Memory | Active Kline 实时计算 |
| Redis | 最新 K 线、热点查询 |
| RocksDB | 本地持久化计算状态 |
| MySQL / PostgreSQL | 历史 K 线、结构化查询 |
| ClickHouse | 大规模历史行情与分析 |
| Kafka | 事件日志、有限期限内重放 |
| Object Storage | 长期原始数据归档 |

假设有 5,000 个 Instrument，每个 Instrument 每分钟生成一根 K 线：

| 指标 | 估算 |
|---|---:|
| 每天 1m K 线数量 | 720 万 |
| 每年 1m K 线数量 | 26.28 亿 |
| 假设每条记录 100 Bytes | 262.8 GB / 年 |

仅为单一价格类型、单一周期的原始数据估算，不含索引、副本和存储引擎开销。

因此，冷热分层、压缩、批量写入、数据保留策略和查询路由都是值得关注的技术课题。

### 课题十一：实时推送与查询的一致性

用户打开交易页面，通常会先通过 REST API 加载历史 K 线，然后通过 WebSocket 接收实时 K 线更新。

问题在于两个操作之间可能存在数据缺口。

```text
10:00:01  REST Snapshot
10:00:02  Kline Update A
10:00:03  Kline Update B
10:00:04  WebSocket Connected
```

Update A 和 B 可能没有被用户收到。

常见解决方案是 Snapshot + Delta，配合 Sequence 或 Version。

```mermaid
sequenceDiagram
  participant C as Client
  participant R as REST API
  participant W as WebSocket
  C->>W: Subscribe
  W-->>C: Buffer Updates
  C->>R: Get Snapshot
  R-->>C: Snapshot + Version
  W-->>C: Live Updates
  Note over C: Merge & Deduplicate
```

客户端可以先建立订阅并缓存更新，然后获取 Snapshot，再根据版本号合并数据。

这要求 REST 和 WebSocket 使用可比较的版本语义。如果没有这种机制，通常需要通过重新拉取最近几根 K 线来实现最终一致性。

### 课题十二：数据校验与可观测性

传统服务监控关注 CPU、Memory、QPS、Latency、Error Rate。

但行情系统还需要监控业务数据本身。

| 监控指标 | 目的 |
|---|---|
| Consumer Lag | 是否存在消费积压 |
| Event Time Lag | 行情距离真实事件时间有多远 |
| Sequence Gap Count | 是否存在数据缺失 |
| Duplicate Count | 是否存在重复事件 |
| Out-of-order Count | 是否发生乱序 |
| Late Event Count | 是否存在迟到事件 |
| Kline Finalization Delay | K 线完成是否及时 |
| Kline Mismatch Count | 不同数据源或计算路径是否一致 |
| Stale Kline Count | 应更新的行情是否长时间未更新 |
| Replay Duration | 故障恢复需要多久 |
| Correction Count | 历史数据修正是否异常 |

还可以建立独立的数据校验任务。

例如对齐时间边界和统计口径后，验证：

```text
5m Volume == Sum(5 × 1m Volume)

5m High == Max(5 × 1m High)

5m Low == Min(5 × 1m Low)
```

以及 K 线自身的不变量（Invariant）：

```text
High >= Open
High >= Close

Low <= Open
Low <= Close

High >= Low

Volume >= 0
Trade Count >= 0
```

更进一步，可以通过原始 Trade 独立重算 K 线，与线上计算结果进行 Reconciliation。

这是发现静默数据错误（Silent Data Corruption）的重要手段。

## 六、你接下来应该如何学习

结合你之前提到的学习方式，你更喜欢从零构建一个系统，然后随着需求的增加不断解决问题，而不是先面对一个完整的复杂系统，再逐个理解其中的组件。

我建议你使用 Java + Spring Boot + Kafka，自己从零实现一个 Mini Market Data Engine。

### Phase 1：纯 Java Kline Engine

预计学习重点：业务语义与数据结构。

```mermaid
flowchart TD
  T["Trade Generator"] --> K["Kline Calculator"] --> S["In-memory Kline State"]
```

实现 Trade 数据结构、OHLCV 计算、时间分桶、Active Kline、Closed Kline、空 K 线、多周期聚合。

暂时不使用 Kafka、Redis、数据库，先通过 JUnit 把所有业务逻辑测试正确。

### Phase 2：引入 Kafka

重点学习 Partition、Consumer Group、Offset、Rebalance、消息顺序和重复消费。

主动模拟乱序、重复、消息丢失、迟到事件等问题，然后逐个解决。

### Phase 3：引入持久化与故障恢复

使用 MySQL 或 PostgreSQL 存储历史 K 线，使用 Redis 缓存最新行情。

实现 Snapshot、Checkpoint、Replay、Backfill，并且尝试在计算过程中直接 Kill 掉 Java 进程，验证重启后结果是否正确。

### Phase 4：实现行情 API

通过 Spring Boot 实现：

```text
GET /api/v1/klines

GET /api/v1/ticker

GET /api/v1/trades

WS  /ws/market-data
```

实现历史查询、实时订阅、Active Kline 推送、Snapshot 与增量合并。

### Phase 5：性能优化与压测

模拟多个币对、高频成交以及热门币对热点，使用 JMH、JFR 等工具分析性能。

研究 BigDecimal 与 Fixed-point 的性能差异、Java GC、内存分配、Single Writer、Batch Processing、Backpressure。

### Phase 6：扩展到完整行情系统

```mermaid
flowchart TD
  M["Mini Matching Engine"] --> K["Kafka Event Stream"]
  K --> C["Kline Engine"]
  K --> T["Ticker Engine"]
  K --> D["Depth Engine"]
  K --> I["Index Price"]
  K --> P["Mark Price"]
  K --> A["Indicators"]
  C --> S["Storage + Cache"]
  T --> S
  D --> S
  I --> S
  P --> S
  A --> S
  S --> W["REST + WebSocket"]
```

这个项目可以同时帮助你学习交易所业务、Java 并发、Spring Boot、Kafka、TDD、实时计算和分布式系统设计，不需要把它们割裂开来学习。

## 七、建议你入职后重点搞清楚的问题

行情系统 Onboarding Checklist：

- [ ] **数据源**：我们的 K 线原始数据来自哪里？权威数据源是什么？
- [ ] **计算模型**：所有周期独立计算，还是通过小周期聚合？
- [ ] **分片模型**：按照 Instrument、产品类型还是其他维度分片？
- [ ] **并发模型**：是否采用 Single Writer？如何处理热门币对？
- [ ] **时间语义**：使用 Event Time 还是 Processing Time？
- [ ] **生命周期**：Active Kline 如何创建、更新、关闭？
- [ ] **数据顺序**：Sequence ID 的唯一性、连续性范围是什么？
- [ ] **幂等性**：如何处理重复成交和 Kafka 重复消费？
- [ ] **故障恢复**：Snapshot 和 Offset 如何保证一致？
- [ ] **数据修复**：如何 Backfill 和 Recalculate 历史 K 线？
- [ ] **存储模型**：Active Kline 和 Historical Kline 分别存在哪里？
- [ ] **数据分发**：REST 和 WebSocket 如何保证一致性？
- [ ] **精度管理**：价格、数量、成交额如何表示和计算？
- [ ] **SLA**：行情延迟、可用性、数据正确性的要求是什么？
- [ ] **历史事故**：过去发生过哪些行情数据相关的 Incident？

## 八、推荐学习资料

可以先从交易所公开 API 文档入手，因为这些文档会直接暴露很多业务数据的定义。

| 资料 | 学习重点 |
|---|---|
| [OKX API Documentation](https://www.okx.com/docs-v5/en/) | Instrument、Ticker、Candlestick、Mark Price、Index Price |
| [Binance Spot API](https://developers.binance.com/docs/binance-spot-api-docs) | Trade、Aggregate Trade、Depth、WebSocket |
| [Apache Kafka Documentation](https://kafka.apache.org/documentation/) | Partition、Offset、Transaction |
| [Apache Flink Documentation](https://flink.apache.org/) | Event Time、Watermark、Window、Checkpoint |
| [TradingView Datafeed API](https://www.tradingview.com/charting-library-docs/latest/connecting_data/) | K 线历史查询与实时更新协议 |
| 《Designing Data-Intensive Applications》 | Stream Processing、Replication、Partitioning |
| 《Streaming Systems》 | 时间窗口、迟到事件、流式计算正确性 |

我认为你现阶段最值得深入学习的三个主题是：

**第一，Event Time、Window、Watermark。** 这是实时行情计算的理论基础。

**第二，Stateful Stream Processing。** 如何管理状态、保证幂等性、实现故障恢复，以及如何保证最终计算结果正确。

**第三，Market Data Semantics。** 深入理解不同产品、不同价格类型、不同时间周期和不同数据源的业务含义。

你之前做对象存储，更多是在管理分布式系统中的状态；现在做行情系统，则是在管理**随着时间持续演进的状态**。

这个时间维度的引入，使得乱序、迟到、窗口边界、历史修正、事件重放都变得非常重要。

K 线计算公式本身可能十分钟就能学会，但要构建一个在高并发、网络异常、服务重启、数据乱序等各种情况下，仍然能够持续输出正确金融数据的系统，才是这个领域真正有技术含量的地方。

## 附录：如何用 Agent 完成六阶段学习项目

这里是后续讨论新增的学习实践建议，不替代上面的原学习计划。

### 你不是只负责 Code Review 或验收的旁观者

建议采用 **Human-led, Agent-assisted Engineering（人主导、Agent 辅助的工程实践）**。你在项目中同时扮演领域需求负责人、系统架构师、关键逻辑开发者、测试设计者和技术验收者；Agent 更多承担编码、脚手架、测试执行、实验自动化与文档工作。

你的目标不是让 Agent 尽快交付一套看起来完整的系统，而是在不同的演化阶段理解为什么有这些问题、有哪些解决方案、各自的限制是什么，以及如何用实验验证自己的判断。

### 每阶段的学习循环

1. **先理解 Problem**：在 Agent 写代码之前，自己先说明业务需求、输入输出和约束，画出数据流。
2. **定义可验证的行为**：自己写出或口头描述关键测试用例、预期结果、业务不变量（Invariant）。
3. **设计方案**：先独立思考，再让 Agent 给出两到三种设计、权衡、失败模式；你决定方案。
4. **小范围实现**：让 Agent 实现单个模块或一小组行为，保留小而可读的 commit。对 K 线核心计算、窗口边界、幂等与恢复逻辑，建议你至少亲手实现一次。
5. **Review 与实验**：逐行理解关键路径，运行测试，主动制造反例（乱序、重复、迟到、宕机、热点）。
6. **验收、复述与复盘**：不依赖 Agent 的解释，用自己的话说明架构、数据正确性保证、取舍和已知限制。达到验收标准才开始下一阶段。

### 六个 Phase 的职责与验收门槛

| Phase | 你主要负责 | Agent 主要负责 | 是否过关的证据 |
|---|---|---|---|
| 1 · 纯 Java | 定义成交语义、时间桶、OHLCV、自己实现核心聚合与写关键测试 | 脚手架、其他测试、重构建议 | 手算与程序结果一致，边界用例通过 |
| 2 · Kafka | 理解分区、顺序、Offset、重复与乱序的正确性 | Docker Compose、Producer/Consumer、故障注入工具 | 可复现重复、乱序与积压；无静默数据错误 |
| 3 · 存储恢复 | 设计状态/Offset 一致性、回放与修复语义 | 持久化实现、重启脚本、测试 | kill/restart 后与从头重算的权威结果一致 |
| 4 · API | 定义 REST/WS 契约、版本、快照到实时的衔接 | Spring Boot API、WebSocket 客户端、联调 | 断线重连不遗漏或重复应用状态，旧版本不能覆盖新版本 |
| 5 · 性能 | 定义 workload、SLO、延迟/吞吐及正确性底线 | JMH/JFR、压测程序、报告 | 有可重复的 baseline 和性能改进证据，无语义回归 |
| 6 · 扩展 | 选择产品与价格类型，确认数据口径和架构演化 | 扩展模块、集成测试、架构文档 | 各数据源独立、端到端一致，清楚何者尚未完成 |

### Phase 1 的第一组验收用例

- 单笔成交：O=H=L=C，Volume 正确。
- 同一分钟内五笔成交：O=100、H=108、L=98、C=103、V=9、Turnover=918、Count=5。
- 10:00:59.999 的成交归入 10:00 桶；10:01:00.000 的成交归入 10:01 桶。
- 两个 Instrument 的状态相互隔离。
- 无成交的时间桶：按照事先定义的空 K 线规则处理。
- Active Kline 到 Closed Kline 的转换不产生重复或丢失。
- 对齐的多周期聚合与直接计算结果一致，并明确空窗口规则。

先不要一开始就引入 Spring Boot、Kafka、Redis 和数据库。第一阶段的重点是把纯领域模型算对。你越理解核心业务不变量，后续就越有能力判断 Agent 生成的实现到底是否正确。

这个练习使用完全虚构的交易数据与独立项目；不要把公司内部代码、数据、架构、日志或密钥上传到未获批准的 AI 工具。
