export interface ProjectLink {
  label: string;
  url: string;
}

export interface ProjectDiagram {
  title: string;
  mermaid: string;
}

export interface ProjectImage {
  src: string;
  alt: string;
  caption?: string;
}

export interface TextGroup {
  title: string;
  items: string[];
}

export type TextBlock = string | (string | TextGroup)[];

export interface ProjectMetric {
  value: string;
  label: string;
}

export interface Project {
  slug: string;
  title: string;
  company: string;
  description: string;
  problem: TextBlock;
  role: TextBlock;
  approach: TextBlock;
  keyDesign: string[];
  keyDecisions: string[];
  challenges?: string[];
  techStack: string[];
  result: TextBlock;
  learned: TextBlock;
  bulletSections?: boolean;
  futureDirection?: TextBlock;
  futureDiagram?: ProjectDiagram;
  summary: { problem: string; role: string; result: string };
  featured: boolean;
  highlighted?: boolean;
  outcome?: string;
  metrics?: ProjectMetric[];
  icon?: string;
  links?: ProjectLink[];
  diagrams?: ProjectDiagram[];
  images?: ProjectImage[];
}

export const projects: Project[] = [
  // --- TikTok ---
  {
    slug: 'object-storage-metadata-control-plane',
    highlighted: true,
    summary: {
      problem: "Keep object-storage metadata available under heavy read traffic and backend failures.",
      role: "Owned the metadata control plane, including cache design, credential security, and the RDS-to-KV migration.",
      result: "Supported ~160k reads/s per region across dozens of virtual regions.",
    },
    title: 'Object Storage Metadata Control Plane',
    company: 'TikTok',
    description:
      'Owned and evolved the metadata control plane for TikTok\'s object storage platform, supporting globally distributed storage infrastructure with cache-first serving and graceful degradation.',
    problem:
      'Object storage metadata was a critical dependency for every read/write request. The workload was extremely read-heavy (peaking at ~160k reads/s per region) and write-light (<1k writes/s). The system needed to serve metadata at scale across dozens of virtual regions (US, Southeast Asia, China, Europe) while tolerating backend failures gracefully.',
    role:
      'System owner responsible for the metadata control plane — designing cache logic, credential security, authentication integration, and leading the backend migration from RDS to KV.',
    approach:
      'Built a cache-first serving strategy with multiple layers of backend protection. Cache warmup on startup prevented cold-start stampedes during large-scale restarts. TTL jitter randomized expiration times to prevent cache avalanche. Singleflight coalesced concurrent requests for the same key to prevent cache breakdown on hot-key expiry. Negative caching (caching 404 responses) prevented cache penetration from queries on non-existent buckets. Async refresh combined with singleflight kept hot entries fresh without blocking callers. Graceful degradation extended cache timestamps and returned stale data when the underlying DB/KV experienced failures.',
    keyDesign: [
      'Cache-first serving with stale-tolerant refresh and configurable TTL tiers',
      'Cache warmup on startup to prevent cold-start stampede when instances restart at scale',
      'TTL jitter to randomize expiration times and prevent cache avalanche (mass simultaneous expiry)',
      'Singleflight to coalesce concurrent requests for the same key, preventing cache breakdown on hot-key expiry',
      'Negative caching (cache 404 responses) to prevent cache penetration from queries on non-existent buckets',
      'Async refresh for warm-but-aging entries, sync load for cold misses',
      'Graceful degradation: extend cache timestamps and return stale data on backend errors',
    ],
    keyDecisions: [
      'Prioritized availability over consistency — when the DB was down, reads continued serving stale cached data while writes failed; this was acceptable because the workload was overwhelmingly read-heavy and metadata staleness was tolerable',
      'Metadata writes were infrequent (<1k/s) and not latency-sensitive, making write failures during DB outages an acceptable trade-off for uninterrupted read availability',
      'Optimized backend protection under high read traffic rather than optimizing write paths',
    ],
    techStack: ['Go', 'Redis', 'KV Store', 'Distributed Systems', 'Object Storage'],
    result:
      'Maintained and improved a business-critical metadata control plane handling ~160k reads/s per region across dozens of virtual regions globally, serving multiple large-scale product teams with high availability.',
    learned:
      'Deepened understanding of cache design trade-offs at scale — defending against the classic cache failure modes (avalanche, breakdown, penetration), knowing when to serve stale data, and how to build degradation strategies that keep services available during partial outages.',
    featured: true,
    metrics: [
      { value: '~160k', label: 'Reads/s per region' },
      { value: 'Dozens', label: 'Virtual regions' },
      { value: '<1k/s', label: 'Write traffic' },
    ],
    diagrams: [
      {
        title: 'Metadata Control Plane Architecture',
        mermaid: `flowchart LR
    Gateway[Storage Gateway API]
    subgraph Meta[Metadata Control Plane]
        Cache[Local Memory Cache]
        Logic[Metadata APIs / Business Logic]
        Auth[Service Identity Auth]
        Encrypt[Credential Encryption]
        Validate[Validation]
        Cache --> Logic
        Logic --> Auth
        Logic --> Encrypt
        Logic --> Validate
    end
    Gateway --> Cache
    Logic --> KV[(KV Store)]
    Logic -. legacy / migration .-> SQL[(SQL / RDS)]`,
      },
      {
        title: 'Cache Flow',
        mermaid: `flowchart TD
    A[Request Metadata] --> B{Cache Exists?}
    B -- No --> C[SingleFlight Sync Load from DB/KV]
    C --> D[Update Cache]
    D --> E[Return Metadata]
    B -- Yes --> F{Age < TTL/2?}
    F -- Yes --> E
    F -- No --> G{Age < TTL?}
    G -- Yes --> H[Return Cached Immediately]
    H --> I[Trigger Async Refresh]
    I --> J[SingleFlight Async Load]
    J --> D
    G -- No --> K[SingleFlight Sync Refresh]
    K --> D
    C -. DB/KV Error .-> M[Return Internal Error]
    J -. DB/KV Error .-> L[Extend Cache / Return Old]
    K -. DB/KV Error .-> L`,
      },
    ],
  },
  {
    slug: 'rds-to-kv-online-migration',
    outcome: 'Zero downtime · Dozens of regions',
    summary: {
      problem: "Migrate metadata from RDS to KV — aligning with the ToB storage stack for consistency and lower operational complexity, and leveraging KV's natural fit for bucket-name lookups — without downtime or data loss.",
      role: "Led the system design and implementation, partnered with SRE on the production rollout, and monitored system health throughout the migration.",
      result: "Completed the online migration on clusters across dozens of regions, with zero downtime and rollback safety throughout.",
    },
    highlighted: true,
    title: 'RDS to KV Online Migration',
    company: 'TikTok',
    description:
      'Migrated the metadata backend from RDS to KV without downtime using a 6-stage rollout strategy with dual-write, backfill, consistency verification, and rollback safety at every phase.',
    problem:
      'The metadata control plane needed to migrate from RDS to KV for two reasons: aligning with the ToB storage product stack for consistency and lower operational complexity, and because looking up bucket metadata by bucket name was a natural fit for KV storage. However, the service was a critical dependency for object access — any downtime or data loss was unacceptable.',
    role:
      'Led the system design and implementation, partnered with SRE on the production rollout, and monitored system health throughout the migration.',
    approach:
      'Designed a 6-stage online migration: (1) introduce migration wrapper with RDS as sole backend, (2) enable dual-write from RDS to KV, (3) backfill historical data with a migration tool, (4) switch primary to KV with RDS as secondary, (5) run consistency verification and repair using updatedAt timestamps, (6) cut over to KV-only. Each stage supported rollback to RDS.',
    keyDesign: [
      'Migration wrapper abstracting the storage layer for dynamic traffic switching',
      'Dual-write strategy during transition with configurable write ordering',
      'Backfill tool for copying existing records from RDS to KV',
      'Consistency verification with timestamp-based repair mechanism',
      'Rollback capability maintained at every migration phase',
    ],
    keyDecisions: [
      'Favored migration safety over rollout simplicity — staged approach over big-bang cutover',
      'Maintained rollback capability at every phase to reduce risk',
      'Used dynamic configuration for traffic switching rather than code deployments',
    ],
    challenges: [
      'Ensuring correctness during zero-downtime migration',
      'Preventing data inconsistency between RDS and KV during dual-write',
      'Designing safe rollback under partial rollout failure',
    ],
    techStack: ['Go', 'RDS', 'KV Store', 'Distributed Systems'],
    result:
      'Successfully completed the online metadata backend migration on clusters across dozens of regions with zero downtime, preserving rollback safety throughout the migration and reducing migration risk without service disruption.',
    learned:
      'Gained deep experience in online migration patterns — dual-write, staged rollout, consistency verification, and the importance of rollback-safe design in mission-critical systems.',
    featured: true,
    links: [{ label: 'Read the deep dive (中文)', url: '/blog/tech/notes/rds-to-kv-online-migration/' }],
    metrics: [
      { value: 'Zero', label: 'Downtime' },
      { value: '6', label: 'Migration stages' },
      { value: 'Dozens', label: 'Regions migrated' },
    ],
    diagrams: [
      {
        title: 'Migration Rollout Stages',
        mermaid: `flowchart LR
    S0["Stage 0\\nRDS Only"]
    S1["Stage 1\\nMigration Wrapper\\nRead/Write: RDS"]
    S2["Stage 2\\nDual Write\\nWrite: RDS → KV\\nRead: RDS"]
    S3["Stage 3\\nBackfill\\nExisting Data"]
    S4["Stage 4\\nKV Primary\\nWrite: KV → RDS\\nRead: KV"]
    S5["Stage 5\\nConsistency\\nVerification"]
    S6["Stage 6\\nKV Only"]
    S0 --> S1 --> S2 --> S3 --> S4 --> S5 --> S6
    R["Rollback to RDS"]
    S1 -. rollback .-> R
    S2 -. rollback .-> R
    S4 -. rollback .-> R
    S5 -. rollback .-> R`,
      },
    ],
  },
  {
    slug: 'credentials-encryption',
    summary: {
      problem: "Protect plaintext AK/SK credentials against database exposure.",
      role: "Led the project from system design and implementation through production rollout, monitoring system health throughout the rollout.",
      result: "Rolled out credential protection to clusters across dozens of regions with zero downtime.",
    },
    title: 'Credentials Encryption',
    company: 'TikTok',
    description:
      'Introduced encryption for sensitive AK/SK credentials in the metadata persistence layer with backward-compatible rollout and zero-downtime deployment.',
    problem:
      'Sensitive credentials (AK/SK) were stored in plaintext in the metadata persistence layer. Security hardening was required to reduce the blast radius of potential database exposure.',
    role:
      'Led the project from system design and implementation through production rollout, monitoring system health throughout the rollout. Designed and implemented the credential encryption layer and a backward-compatible rollout strategy.',
    approach:
      'Introduced a credential security layer that encrypts credentials before persistence and conditionally decrypts on authorized read paths. Rolled out with a feature switch: decryption logic was always enabled for backward compatibility, encryption was enabled for new writes, and historical plaintext records were backfilled via a migration tool.',
    keyDesign: [
      'Encrypt credentials before persistence, conditional decryption on authorized read paths',
      'Feature switch for gradual encryption rollout',
      'Always-on decryption for backward compatibility with existing plaintext records',
      'Migration tool to backfill encryption for historical credentials',
    ],
    keyDecisions: [
      'Introduced encryption without requiring a coordinated service-wide cutover',
      'Maintained backward compatibility for existing plaintext records during rollout',
      'Used feature switches to control rollout pace and enable rollback',
    ],
    challenges: [
      'Introducing encryption without service downtime',
      'Maintaining backward compatibility for existing plaintext records',
      'Avoiding read/write disruption during rollout',
    ],
    techStack: ['Go', 'KV Store', 'Encryption'],
    result:
      'Reduced blast radius of database exposure, improved metadata security posture, and completed the credential protection rollout on clusters across dozens of regions with zero downtime.',
    learned:
      'Learned the value of backward-compatible security rollouts — applying encryption incrementally with always-on decryption avoids the fragility of big-bang security migrations.',
    featured: false,
    metrics: [
      { value: 'Zero', label: 'Downtime' },
      { value: 'Dozens', label: 'Regions deployed' },
    ],
    diagrams: [
      {
        title: 'Credential Encryption Flow',
        mermaid: `flowchart LR
    Caller[Admin / Gateway / Authorized Service]
    Caller --> Meta[Metadata Service]
    Meta --> Policy[Credential Security Layer]
    Policy --> Enc[Encrypt Before Persistence]
    Policy --> Dec[Conditional Decryption]
    Enc --> KV[(KV Store)]
    Dec --> Caller2[Authorized Caller]`,
      },
    ],
  },
  {
    slug: 'quota-automation-traffic-governance',
    bulletSections: true,
    outcome: '~60k buckets · 3 main regions',
    summary: {
      problem: 'Reclaim excess quota safely while reducing manual requests and cluster oversubscription risk.',
      role: 'Led service design, safety policies, rollout, and customer onboarding across versions. Another team supplied the prediction model.',
      result: 'Onboarded ~60k buckets across CN, SG, and US, reducing excess allocated quota.',
    },
    highlighted: true,
    title: 'Quota Automation & Traffic Governance',
    company: 'TikTok',
    description:
      'Built object-storage capacity governance from scratch to reduce throughput oversubscription: conservative prediction validation, gradual quota reclamation, asymmetric scaling policies, progressive customer onboarding, and peak-hour tidal throttling.',
    problem: [
      {
        title: 'Capacity & Operations',
        items: [
          'Excess allocation: evolving workloads left many buckets with more quota than needed; total allocated quota exceeded safe physical cluster capacity.',
          'Manual overhead: frequent user quota requests created a growing operational burden for the storage team.',
        ],
      },
      {
        title: 'Asymmetric Risks',
        items: [
          'Scale-down: variable traffic and critical workloads made underestimated peaks dangerous — automated reductions could disrupt production traffic.',
          'Scale-up: aggressive increases could worsen cluster oversubscription. Safe automation mattered more than maximum coverage.',
        ],
      },
    ],
    role: [
      'Ownership: led service evolution, design, safety policies, production rollout, and customer onboarding across versions.',
      'Implementation: built prediction validation, policy evaluation, guardrails, execution, notifications, and tidal throttling.',
      'Model boundary: another internal team supplied the prediction model, based on 21-day historical data.',
    ],
    approach: [
      'Daily pipeline: consume 21-day traffic predictions → validate against recent traffic → evaluate asymmetric scaling policies → execute bounded quota changes.',
      {
        title: 'Progressive Rollout',
        items: [
          'V1: validate the architecture on internal test buckets, including my own.',
          'V2: introduce production scale-down in batches, starting with lower-criticality workloads. For each batch: create a dedicated communication group with bucket owners, send group announcements explaining the rollout, provide detailed user-facing documentation, and offer a whitelist opt-out before enabling auto-adjustment.',
          'V3: extend to controlled scale-up with stricter thresholds.',
        ],
      },
    ],
    keyDesign: [
      'Prediction validation: skip buckets with missing or stale predictions, or predictions below the previous 7-day traffic maximum; accept less reclamation to protect valid traffic.',
      'Gradual scale-down: reduce quota by at most 5% per day, keeping changes meaningful and observable while limiting impact and allowing monitoring and customer feedback.',
      'Tiered scale-up: auto-approve increases ≤20% for small-traffic buckets; larger increases or larger buckets require human review.',
      'Whitelist exemption: owners can opt workloads out of automatic adjustment.',
      'Tidal throttling: temporarily lower high-throughput bucket quotas during configurable, predictable peak windows to address acute pressure beyond long-term governance; alert on restoration failures.',
      'Notifications: send bucket owners a Lark message for every quota change, with before/after values.',
      'Observability: track bucket-level decisions, adjustments, and errors.',
    ],
    keyDecisions: [
      'Conservative inputs: treat predictions as signals, not ground truth; validate against observed traffic to avoid anomalous forecasts.',
      'Asymmetric protection: gradual, rate-limited scale-down protects customers; tiered scale-up review protects the platform.',
      'Bounded impact: combine daily limits, bucket-size tiers, manual review, whitelist exemptions, and progressive rollout.',
      'Selective automation: automate low-risk changes with understood impact; keep high-risk changes under human review.',
      'Operational readiness: make customer communication, documentation, exemptions, and onboarding part of production rollout.',
    ],
    challenges: [
      'Safety boundaries: deciding what to automate under uncertain demand and imperfect predictions was harder than implementation.',
      'Organizational readiness: contact owners, explain governance, prepare documentation, and handle exemptions before changing customer quotas.',
      'Coverage vs. safety: aggressive reclamation risks legitimate traffic; excessive caution leaves oversubscription unresolved.',
      'Failure handling: skip individual execution failures for daily re-evaluation rather than retry; alert for manual intervention if tidal quota restoration fails.',
    ],
    techStack: ['Go', 'Distributed Rate Limiter', 'Kafka', 'Lark API', 'Object Storage'],
    metrics: [
      { value: '~60k', label: 'Buckets managed' },
      { value: '3', label: 'Main regions' },
      { value: '≤5%', label: 'Daily scale-down cap' },
    ],
    result: [
      'Scale: onboarded ~60k buckets across CN (~40k), SG (~10k), and US (~10k).',
      'Capacity: reduced unnecessary allocation and progressively mitigated storage-cluster oversubscription risk.',
      'Operations: replaced largely manual, reactive governance with continuous automation, conservative validation, gradual scale-down, bounded scale-up, and human review and override.',
      'Production safeguards: combined progressive rollout, bucket-level observability, customer-facing processes, and tidal throttling for layered peak-hour protection.',
    ],
    learned: [
      'Asymmetric safety: scale-down must protect users; scale-up must protect platform capacity.',
      'Conservative automation: uncertain predictions favor no action over unsafe action, with impact constrained at multiple levels.',
      'People matter: technical readiness can precede organizational and customer readiness.',
    ],
    futureDirection: [
      'Proposed change: evolve the synchronous pipeline by retaining validation and quota decisions in the server, and moving ticket creation and notifications to Kafka workers.',
      {
        title: 'Benefits',
        items: [
          'Failure isolation: slow or failed ticketing and messaging requests would no longer block policy evaluation; Kafka would buffer pending work.',
          'Independent scaling: scale workers with bounded concurrency to protect downstream services.',
        ],
      },
      {
        title: 'Tradeoffs',
        items: [
          'Consistency and operations: completion becomes eventually consistent, with additional Kafka operational overhead.',
          'Recovery: require idempotency and per-step progress to prevent duplicate tickets or messages, bounded retries, a dead-letter queue, and lag monitoring.',
          'Decision safety: preserve per-bucket ordering, check for stale quota decisions before execution, and retain existing approval gates.',
        ],
      },
    ],
    futureDiagram: {
      title: 'Proposed Async Architecture',
      mermaid: `flowchart TD
    subgraph Server["Governance Server · Policy Evaluation"]
        Pred[Fetch Prediction Data] --> Validate[Validate Data]
        Validate --> Eligible[Whitelist Filtering & Gradual-Rollout Checks]
        Eligible --> Compute[Calculate Target Quota]
        Compute --> Event[Create Bucket Adjustment Event]
    end
    Event -->|Publish durably| Kafka[(Kafka)]
    subgraph Workers["Worker Consumer Group · Independent Scaling"]
        W1[Worker 1]
        W2[Worker 2]
        WN[Worker N]
    end
    Kafka --> W1 & W2 & WN
    W1 & W2 & WN --> Ticket[Create Ticket · Preserve Approval Gates]
    Ticket --> Message[Send Lark Message]
    Ticket -. Failed operation .-> Retry[Bounded Retry / Dead-Letter Queue]
    Message -. Failed operation .-> Retry`,
    },
    featured: true,
    diagrams: [
      {
        title: 'Quota Automation Pipeline',
        mermaid: `flowchart TD
    Pred[21-Day Traffic Predictions\\nfrom upstream team]
    Filter1[Filter Whitelisted Buckets]
    Validate{Prediction ≥\\n7-Day Max Traffic?}
    Skip1[Skip Bucket]
    Decision{Scale Down\\nor Scale Up?}
    Down[Gradual Scale Down\\nMax 1x/day, ≤5% reduction]
    Up{Bucket Size\\nTier?}
    SmallCheck{Increase\\n≤ 20%?}
    SmallAuto[Auto Approve]
    SmallReview[Human Review]
    LargeReview[Human Review]
    Apply[Apply Quota Change]
    Metrics[Record Metrics]
    Notify[Lark Notification\\nold → new quota]
    Pred --> Filter1 --> Validate
    Validate -- no --> Skip1
    Validate -- yes --> Decision
    Decision -- scale down --> Down --> Apply
    Decision -- scale up --> Up
    Up -- small bucket --> SmallCheck
    Up -- large bucket --> LargeReview --> Apply
    SmallCheck -- yes --> SmallAuto --> Apply
    SmallCheck -- no --> SmallReview --> Apply
    Apply --> Metrics --> Notify`,
      },
      {
        title: 'Progressive Rollout Strategy',
        mermaid: `flowchart LR
    V1["V1\\nInternal Validation\\nOwn test buckets"]
    V2["V2\\nProduction Scale-Down\\nBatch onboarding\\nCustomer communication"]
    V3["V3\\nControlled Scale-Up\\nStricter thresholds\\nHuman review gates"]
    V1 --> V2 --> V3`,
      },
      {
        title: 'Layered Capacity Defense',
        mermaid: `flowchart TD
    subgraph Long["Long-Term: Quota Automation"]
        QA[Daily Scheduled Job]
        QA --> Align[Gradually align allocated\\nquota with actual demand]
    end
    subgraph Short["Short-Term: Tidal Throttling"]
        Peak[Peak Hour Trigger]
        Peak --> Restrict[Temporarily restrict\\nhigh-throughput buckets]
        Restrict --> Restore[Restore after peak]
    end
    Long --- Short
    Risk[Platform Capacity Risk]
    Long --> Risk
    Short --> Risk`,
      },
    ],
  },
  {
    slug: 'kv-service-identity-authentication',
    summary: {
      problem: "Replace unauthenticated KV store access with secure service identity.",
      role: "Evaluated authentication options and executed a staged service-identity rollout with rollback support.",
      result: "Rolled out standardized database authentication to clusters across dozens of regions with zero downtime.",
    },
    title: 'KV Store Service Identity Authentication',
    company: 'TikTok',
    description:
      'Integrated zero-trust service-identity authentication for KV store access, replacing unauthenticated access with a standardized, identity-based security model via staged online rollout.',
    problem:
      'Access to the internal KV store originally had no authentication. The metadata service needed standardized and secure database access to meet security requirements.',
    role:
      'Evaluated two authentication solutions (a legacy agent-based credential proxy vs the standard zero-trust service identity framework), selected the service identity framework for infrastructure standardization, and executed the staged rollout with rollback support.',
    approach:
      'Deployed the service identity capability first with authentication disabled, registered service identity, enabled compatibility mode (auth optional), then gradually enforced authentication with rollback support at each phase.',
    keyDesign: [
      'Staged rollout: deploy capability → register identity → compatibility mode → gradual enforcement',
      'Compatibility mode allowed both authenticated and unauthenticated access during transition',
      'Rollback support at every phase before full enforcement',
    ],
    keyDecisions: [
      'Selected the standard service identity framework over the legacy credential proxy: the proxy was non-standard (required manually installing and maintaining its agent on every new machine), no longer actively maintained (no dedicated team for support if issues arose), and had sparse, outdated documentation with no clear integration steps or observability guidance — the standard framework meant lower operational complexity as a shared infrastructure component',
      'Used compatibility mode before enforcement to prevent access disruption',
      'Maintained rollback capability during gradual rollout',
    ],
    challenges: [
      'Introducing authentication without service downtime',
      'Maintaining backward compatibility during rollout',
      'Preventing access disruption to the metadata service',
    ],
    techStack: ['Go', 'Zero Trust', 'KV Store', 'Service Identity'],
    result:
      'Standardized KV store authentication, improved access security posture, and completed the rollout on clusters across dozens of regions with zero downtime.',
    learned:
      'Reinforced the pattern of staged security rollouts — compatibility mode before enforcement is essential for zero-downtime security changes in production systems.',
    featured: false,
    metrics: [
      { value: 'Zero', label: 'Downtime' },
      { value: 'Dozens', label: 'Regions deployed' },
    ],
    diagrams: [
      {
        title: 'Staged Authentication Rollout',
        mermaid: `flowchart LR
    S0[Stage 0\\nNo Auth]
    S1[Stage 1\\nDeploy Identity\\nAuth Disabled]
    S2[Stage 2\\nRegister\\nService Identity]
    S3[Stage 3\\nCompatibility Mode\\nAuth Optional]
    S4[Stage 4\\nGradual Rollout]
    S5[Stage 5\\nAuth Enforced]
    S0 --> S1 --> S2 --> S3 --> S4 --> S5
    R[Rollback]
    S3 -. rollback .-> R
    S4 -. rollback .-> R`,
      },
    ],
  },

  // --- Shopee ---
  {
    slug: 'promotion-gateway-cache',
    highlighted: true,
    summary: {
      problem: "Reduce backend fan-out and latency spikes during homepage flash sales.",
      role: "Worked on the gateway API and designed and optimized its two-layer caching strategy.",
      result: "Reduced backend dependency during spikes and improved homepage serving resilience.",
    },
    title: 'Promotion Gateway & Double-Layer Cache',
    company: 'Shopee',
    description:
      'Built the gateway API serving homepage flash-sale traffic with a double-layer cache strategy (local memory + distributed Redis/Memcached) to reduce backend fan-out under traffic spikes.',
    problem:
      'The Shopee homepage served flash-sale traffic with high request volume and strict latency requirements. Backend fan-out to multiple promotion, voucher, and recommendation services caused latency spikes during traffic surges.',
    role:
      'Worked on the gateway API serving homepage promotion traffic, designed and optimized the double-layer cache strategy, and participated in performance and reliability optimization for high-QPS scenarios.',
    approach:
      'Implemented a cache-first serving strategy with two cache layers: a local in-memory cache with short expiration for hot data, and a distributed Redis/Memcached cache with mechanisms for cache invalidation. Data was serialized before cache storage for performance and cross-service compatibility.',
    keyDesign: [
      'Double-layer cache: local in-memory (short TTL) + distributed Redis/Memcached',
      'Cache-first serving strategy optimizing for latency over strict freshness',
      'Data serialization before cache storage for performance and compatibility',
      'Cache invalidation mechanism for the distributed layer',
    ],
    keyDecisions: [
      'Optimized for latency and resilience over strict data freshness',
      'Used local memory cache to absorb traffic spikes before hitting distributed cache',
      'Reduced backend fan-out during peak traffic to protect downstream services',
    ],
    techStack: ['Go', 'Python', 'Redis', 'Memcached', 'Microservices'],
    result:
      'Reduced backend dependency during traffic spikes, improved homepage serving resilience, and supported high-volume promotion traffic during flash sales.',
    learned:
      'Learned the effectiveness of multi-layer caching for high-traffic scenarios — local memory cache absorbs burst traffic that would otherwise overwhelm even distributed caches.',
    featured: false,
    metrics: [
      { value: '2', label: 'Cache layers' },
    ],
    diagrams: [
      {
        title: 'Promotion Gateway Architecture',
        mermaid: `flowchart LR
    Client[Shopee App Homepage]
    Client --> Gateway[Gateway API\\nAggregation Layer]
    Gateway --> L1[Local Memory Cache]
    L1 -->|cache miss| L2[Distributed Cache\\nRedis / Memcached]
    L2 -->|cache miss| P[Promotion Service]
    P --> PDB[(Promotion DB)]
    Gateway --> V[Voucher Service]
    V --> ADB[(Account DB)]
    Gateway --> R[Other Services]`,
      },
    ],
  },
  {
    slug: 'platform-library-engineering',
    summary: {
      problem: "Reduce inconsistent caching, circuit breaking, and rate limiting across Go services.",
      role: "Built shared libraries and tooling for dependency visibility and upgrade planning.",
      result: "Improved engineering consistency, dependency visibility, and library rollout.",
    },
    title: 'Platform Library Engineering & Adoption',
    company: 'Shopee',
    description:
      'Built reusable platform libraries (caching, circuit breaker, rate limiter) and a Library Management System to improve engineering consistency across teams during Shopee\'s Go migration.',
    problem:
      'As Shopee migrated toward Go services, common engineering patterns like caching, circuit breaking, and rate limiting became fragmented across teams. Different services implemented these patterns inconsistently, creating maintenance burden and reliability risk.',
    role:
      'Developed reusable infrastructure libraries, participated in library adoption strategy, and built management tooling for dependency visibility and upgrade planning.',
    approach:
      'Built a suite of reusable platform libraries (double-layer cache, circuit breaker, rate limiter) with standardized interfaces. Created a Library Management System providing visibility into service adoption, dependency mapping, library version usage, and documentation.',
    keyDesign: [
      'Reusable libraries with standardized interfaces: double-layer cache, circuit breaker, rate limiter',
      'Library Management System for adoption tracking and dependency mapping',
      'Version tracking and upgrade visibility across services',
      'Centralized library documentation',
    ],
    keyDecisions: [
      'Prioritized engineering consistency over per-team optimization',
      'Invested in visibility tooling to support safer library upgrades',
      'Reduced duplicated implementation effort by centralizing common patterns',
    ],
    techStack: ['Go', 'Redis', 'Memcached', 'Microservices'],
    result:
      'Improved engineering consistency across teams, achieved better visibility into service dependencies, and reduced friction for library rollout and upgrades.',
    learned:
      'Learned that reusable libraries succeed when paired with visibility tooling — teams adopt shared libraries more readily when they can see version usage, track dependencies, and plan upgrades safely.',
    featured: false,
    diagrams: [
      {
        title: 'Platform Library System',
        mermaid: `flowchart LR
    PT[Platform Team]
    PT --> DLL[Double Layer Cache Lib]
    PT --> CB[Circuit Breaker Lib]
    PT --> RL[Rate Limiter Lib]
    DLL --> LMS[Library Management System]
    CB --> LMS
    RL --> LMS
    LMS --> A[Service A]
    LMS --> B[Service B]
    LMS --> C[Service C]
    LMS --> V[Version Tracking]
    LMS --> U[Upgrade Visibility]
    LMS --> D[Dependency Mapping]`,
      },
    ],
  },

  // --- Duftee (Independent) ---
  {
    slug: 'moma-app',
    summary: {
      problem: "Make expense tracking across multiple currencies and accounts easier.",
      role: "Owned architecture, feature design, and backend development from concept to launch.",
      result: "Shipped a budgeting app with multi-currency tracking and spending analytics to the App Store.",
    },
    title: 'Moma',
    company: 'Duftee',
    description:
      'A budget management iOS app designed for multi-currency expense tracking, helping users monitor spending across different currencies and accounts without touching their real money.',
    problem:
      'People living or working across countries need to track expenses in multiple currencies. Most budgeting apps assume a single currency, making cross-border expense management cumbersome and error-prone.',
    role:
      'Responsible for architecture and feature design, and all backend development. Worked on the product from concept to App Store launch.',
    approach:
      'Built a native iOS app with Swift and SwiftUI for a smooth, responsive user experience. Designed a Go backend to handle multi-currency data, account management, and user sync. Focused on making daily expense recording as fast and frictionless as possible.',
    keyDesign: [
      'Multi-currency support with per-transaction currency selection (SGD, CNY, etc.)',
      'Three transaction types: Expense, Income, and Transfer between accounts',
      'Category-based expense classification for spending analysis',
      'Multiple account management (Cash, PayPal, Debit, etc.)',
      'Monthly and daily statistics with visual breakdowns',
      'Budget setting and tracking',
    ],
    keyDecisions: [
      'Chose native Swift/SwiftUI over cross-platform to deliver the best iOS experience',
      'Designed the data model to be currency-agnostic so adding new currencies requires no schema changes',
      'Prioritized recording speed — users can log an expense in a few taps',
    ],
    techStack: ['Swift', 'SwiftUI', 'Go', 'iOS'],
    result:
      'Shipped to the App Store as a fully functional budgeting app with multi-currency tracking, account management, and spending analytics.',
    learned:
      'Gained end-to-end experience shipping an iOS product — from architecture design and backend API development through App Store review and launch. Learned how product decisions around UX simplicity directly affect user adoption.',
    featured: true,
    icon: '/images/projects/moma/icon.svg',
    links: [
      { label: 'App Store', url: 'https://apps.apple.com/sg/app/id6448210631' },
      { label: 'Website', url: 'https://duftee.com/' },
    ],
    images: [
      {
        src: '/images/projects/moma/homepage.png',
        alt: 'Moma app homepage showing monthly expense and income summary with account balances',
        caption: 'Dashboard with monthly expense/income overview, multiple accounts (Cash, PayPal), and recent transaction history',
      },
      {
        src: '/images/projects/moma/recording.png',
        alt: 'Moma app expense recording screen with category selection and numeric keypad',
        caption: 'Quick expense recording with category classification (Food, Home, Dressing, etc.) and per-transaction currency selection',
      },
      {
        src: '/images/projects/moma/multi_currency.png',
        alt: 'Moma app multi-currency selection screen showing available currencies with country flags',
        caption: 'Multi-currency support — add and switch between currencies (SGD, EUR, USD, CNY, and more) for cross-border expense tracking',
      },
      {
        src: '/images/projects/moma/statistics.png',
        alt: 'Moma app statistics view with donut chart showing spending breakdown by category',
        caption: 'Monthly spending analytics with category breakdown and percentage visualization',
      },
    ],
  },
  {
    slug: 'chill-app',
    summary: {
      problem: "Provide structured exercise guidance and plans tailored to individual preferences.",
      role: "Led architecture, feature design, backend development, and part of the frontend.",
      result: "Core training, AI plans, history, and Apple Watch features are functional; App Store launch is in progress.",
    },
    title: 'Chill',
    company: 'Duftee',
    description:
      'A Kegel exercise training app that helps users create customized workout plans — either manually or via AI-generated recommendations based on personal preferences — and guides them through each session.',
    problem:
      'Kegel exercises are medically recommended for improving urinary incontinence, postpartum recovery, pelvic organ prolapse prevention, prostate health, and overall pelvic floor strength. However, most people lack structured guidance on how to train effectively, and generic plans don\'t account for individual needs.',
    role:
      'Responsible for architecture design, feature design, backend development, and some frontend work. Led the product from concept through development toward App Store launch.',
    approach:
      'Built a native iOS app with Swift and SwiftUI for guided exercise sessions with real-time feedback. Designed a Go backend to handle user data, training plans, and AI integration. Integrated an AI API to generate personalized training plans with dietary and lifestyle suggestions based on user preferences.',
    keyDesign: [
      'Guided exercise sessions with configurable sets, gaps, and reps',
      'AI-powered plan generation based on personal preferences and goals',
      'AI suggestions including dietary, resting, and lifestyle recommendations',
      'Training history tracking with 7-day summary, completion rates, and habit calendar',
      'Apple Watch companion app for hands-free workouts',
      'Discovery Hub with educational content on Kegel exercise benefits',
    ],
    keyDecisions: [
      'Integrated AI API for personalized plan generation rather than only offering preset templates',
      'Designed exercise data model to support both custom and AI-generated plans with the same structure',
      'Built Apple Watch companion for convenience during exercises',
    ],
    techStack: ['Swift', 'SwiftUI', 'Go', 'AI API', 'iOS', 'watchOS'],
    result:
      'In active development, approaching App Store launch. Core features — guided exercises, AI plan generation, training history, and Apple Watch support — are functional.',
    learned:
      'Gained experience integrating AI APIs into a consumer product — learned how to design the prompt and response pipeline to generate structured, actionable training plans from user preferences. Also deepened understanding of building companion watchOS apps.',
    featured: false,
    icon: '/images/projects/chill/icon.svg',
    images: [
      {
        src: '/images/projects/chill/homepage.png',
        alt: 'Chill app homepage with exercise configuration, AI training feature, and Apple Watch integration',
        caption: 'Home screen with configurable sets/gaps/reps, AI-powered training plan creation, and Apple Watch companion app',
      },
      {
        src: '/images/projects/chill/exercise.png',
        alt: 'Chill app exercise session in progress with animated mascot guiding the user',
        caption: 'Guided exercise session with real-time rep and set tracking, animated mascot providing visual feedback',
      },
      {
        src: '/images/projects/chill/aiplan.png',
        alt: 'Chill app AI-generated training plan with dietary suggestions',
        caption: 'AI-generated personalized training plan with exercise parameters and dietary/lifestyle recommendations',
      },
      {
        src: '/images/projects/chill/trending.png',
        alt: 'Chill app trending page showing training summary, habits, and monthly calendar',
        caption: 'Training history with 7-day summary, completion tracking, habit analysis, and monthly activity calendar',
      },
    ],
  },
  {
    slug: 'cinnabar-app',
    summary: {
      problem: "Make a thousand-year-old Chinese astrology system accessible without an expert.",
      role: "Co-founded the product, responsible for architecture, backend, and AI integration.",
      result: "Shipped to the App Store with chart casting, AI readings, and bilingual support.",
    },
    title: 'Cinnabar',
    company: 'Duftee',
    description:
      'A Zi Wei Dou Shu (紫微斗数) iOS app that casts your Purple Star astrology chart and explains every palace and star in everyday words — with AI-powered readings for love, career, money and the year ahead.',
    problem:
      'Zi Wei Dou Shu (Purple Star Astrology) is a traditional Chinese astrology system with over a thousand years of history. Reading a chart requires expert knowledge — 14 major stars across 12 palaces, decade-long life chapters, and yearly transformations. Most people have no way to cast or interpret a chart on their own.',
    role:
      'Co-founded the product. Responsible for architecture design, backend development, and AI integration. Worked on the product from concept to App Store launch.',
    approach:
      'Built a native iOS app with Swift and SwiftUI. Designed a Go backend for chart casting and AI-generated readings. Integrated Claude (by Anthropic) for personalized readings that reference the user\'s actual chart rather than generic horoscope text.',
    keyDesign: [
      'Chart casting from birth date, time and city — 14 major stars placed across 12 palaces',
      'Daily sign with the palace, stars and practical advice for today',
      'Year and decade readings with four transformations (四化)',
      'AI-powered personalized readings for love, career, money and wellbeing',
      'Ask your chart — free-form questions answered from your palaces and stars',
      'Chart comparison with friends and family for compatibility',
    ],
    keyDecisions: [
      'Used AI (Claude) for readings rather than pre-written templates — each reading references the user\'s actual star placements',
      'Bilingual (English and Chinese) with star names keeping their Chinese characters',
      'No account needed — chart, daily sign and year work offline, stored on-device',
    ],
    techStack: ['Swift', 'SwiftUI', 'Go', 'AI (Claude)', 'iOS'],
    result:
      'Shipped to the App Store with chart casting, daily signs, AI readings, chart comparison, and bilingual support.',
    learned:
      'Learned how to integrate AI into a domain with deep traditional knowledge — making outputs feel grounded in the chart system rather than generic. Also learned the nuances of Gregorian-to-Chinese calendar mapping.',
    featured: true,
    icon: '/images/projects/cinnabar/icon.png',
    links: [
      { label: 'App Store', url: 'https://apps.apple.com/app/id6838728469' },
      { label: 'Website', url: 'https://cinnabar.cliffdao.com/' },
    ],
    images: [
      {
        src: '/images/projects/cinnabar/chart.webp',
        alt: 'Cinnabar chart screen showing twelve palaces with main star in the center',
        caption: 'Your chart — 14 major stars placed across 12 palaces, cast from your birth date and time',
      },
      {
        src: '/images/projects/cinnabar/today.webp',
        alt: 'Cinnabar daily sign screen with palace and four transformations',
        caption: 'Today\'s sign — the palace your day turns on, with things to do and to avoid',
      },
      {
        src: '/images/projects/cinnabar/reading.webp',
        alt: 'Cinnabar main star reading with keywords and portrait',
        caption: 'AI-powered reading for your main star, with keywords and links to deeper readings',
      },
      {
        src: '/images/projects/cinnabar/ask.webp',
        alt: 'Cinnabar ask-your-chart screen with question and answer referencing palaces',
        caption: 'Ask your chart — answers read from your own palaces and stars, not a generic horoscope',
      },
    ],
  },
  {
    slug: 'pagechime-app',
    summary: {
      problem: "No easy way to add immersive sound effects to physical picture books during read-aloud.",
      role: "Co-founded the product, responsible for architecture, backend, and AI sound-matching pipeline.",
      result: "In device testing, approaching App Store launch. Core features — book scanning, sound matching, read-aloud playback — are functional.",
    },
    title: 'PageChime',
    company: 'Duftee',
    description:
      'A read-aloud companion app that adds sound effects to printed picture books — photograph the pages, and sounds play at the right moment as you read aloud to your child.',
    problem:
      'Reading picture books aloud is a cherished ritual, but the experience is limited to the parent\'s voice alone. Thunder, door creaks, animal calls — sound effects can transform a bedtime story, but there\'s no easy way to add them to physical books.',
    role:
      'Co-founded the product. Responsible for architecture design, backend development, and the AI-powered sound-matching pipeline.',
    approach:
      'Built a native iOS/iPadOS app with Swift and SwiftUI. AI (OpenAI) reads photographed pages and picks sound effects. On-device speech recognition follows along during read-aloud and plays each sound at the right word. Sounds improve over time as parents mark wrong matches.',
    keyDesign: [
      'Photograph pages of any printed book — AI reads the text and picks sounds from the illustrations',
      'Real-time playback — on-device speech recognition triggers sounds at the right words as you read',
      'Sounds improve every night — tap "Wrong" on a bad match and it won\'t play again',
      'Family shelf — share books with up to 6 family members via Sign in with Apple',
      '9 reading languages: English, Mandarin, Cantonese, Spanish, French, German, Japanese, Korean, Portuguese',
      'Privacy-first — voice never leaves the device; page images sent to AI are not stored',
    ],
    keyDecisions: [
      'On-device speech recognition (iOS) instead of cloud — the parent\'s voice never leaves the phone',
      'Parent feedback loop so sounds get better every reading, not just on first setup',
      'Quick-start options: photograph just the cover, or skip photos entirely and let the app listen for sound cues',
    ],
    techStack: ['Swift', 'SwiftUI', 'Go', 'AI (OpenAI)', 'Speech Recognition', 'iOS', 'iPadOS'],
    result:
      'In device testing, approaching App Store launch. Core features functional: book scanning, AI sound matching, real-time read-aloud playback, family sharing, and 9-language support.',
    learned:
      'Learned the challenges of real-time speech-to-text synchronization across multiple languages and reading speeds. Also gained experience designing AI pipelines that combine image understanding with contextually appropriate sound selection.',
    featured: true,
    icon: '/images/projects/pagechime/icon.png',
    links: [
      { label: 'Website', url: 'https://pagechime.cliffdao.com/' },
    ],
    images: [
      {
        src: '/images/projects/pagechime/reading.webp',
        alt: 'PageChime reading screen with the word Thunder glowing and sound playing',
        caption: 'Reading screen — the current sound plays at the right word, with a glow to show what triggered it',
      },
      {
        src: '/images/projects/pagechime/home.webp',
        alt: 'PageChime home screen showing bookshelf and ways to add a book',
        caption: 'Your bookshelf — add books by photographing pages, scanning the cover, or starting without photos',
      },
      {
        src: '/images/projects/pagechime/door.webp',
        alt: 'PageChime reading screen with a door creak sound just played',
        caption: 'A door creak plays as you read the words — tap Wrong if the sound doesn\'t fit',
      },
      {
        src: '/images/projects/pagechime/recap.webp',
        alt: 'PageChime end-of-reading recap with sound count and stars',
        caption: 'After reading — how many sounds played tonight, and stars for the session',
      },
    ],
  },
];
