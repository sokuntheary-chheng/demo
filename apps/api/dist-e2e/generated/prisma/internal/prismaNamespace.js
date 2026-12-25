import * as runtime from "@prisma/client/runtime/client";
export const PrismaClientKnownRequestError = runtime.PrismaClientKnownRequestError;
export const PrismaClientUnknownRequestError = runtime.PrismaClientUnknownRequestError;
export const PrismaClientRustPanicError = runtime.PrismaClientRustPanicError;
export const PrismaClientInitializationError = runtime.PrismaClientInitializationError;
export const PrismaClientValidationError = runtime.PrismaClientValidationError;
export const sql = runtime.sqltag;
export const empty = runtime.empty;
export const join = runtime.join;
export const raw = runtime.raw;
export const Sql = runtime.Sql;
export const Decimal = runtime.Decimal;
export const getExtensionContext = runtime.Extensions.getExtensionContext;
export const prismaVersion = {
    client: "7.10.1",
    engine: "d1b3f377ca835d73fd50954a5e22128b9ebdd6b8"
};
export const NullTypes = {
    DbNull: runtime.NullTypes.DbNull,
    JsonNull: runtime.NullTypes.JsonNull,
    AnyNull: runtime.NullTypes.AnyNull,
};
export const DbNull = runtime.DbNull;
export const JsonNull = runtime.JsonNull;
export const AnyNull = runtime.AnyNull;
export const ModelName = {
    User: 'User',
    UserPreference: 'UserPreference',
    BusinessCategory: 'BusinessCategory',
    BusinessProfile: 'BusinessProfile',
    ScoringConfig: 'ScoringConfig',
    ScoringFactor: 'ScoringFactor',
    DataSource: 'DataSource',
    DatasetVersion: 'DatasetVersion',
    GeographicArea: 'GeographicArea',
    Sangkat: 'Sangkat',
    PointOfInterest: 'PointOfInterest',
    PopulationGridCell: 'PopulationGridCell',
    RoadSegment: 'RoadSegment',
    ImportJob: 'ImportJob',
    ResearchProject: 'ResearchProject',
    ResearchNote: 'ResearchNote',
    DiscoverySearch: 'DiscoverySearch',
    CandidateLocation: 'CandidateLocation',
    SavedLocation: 'SavedLocation',
    LocationAnalysis: 'LocationAnalysis',
    AnalysisFactor: 'AnalysisFactor',
    AnalysisDatasetReference: 'AnalysisDatasetReference',
    LocationComparison: 'LocationComparison',
    ComparisonItem: 'ComparisonItem',
    AiConversation: 'AiConversation',
    AiMessage: 'AiMessage',
    CityReference: 'CityReference',
    Session: 'Session',
    SecurityEvent: 'SecurityEvent',
    EmailToken: 'EmailToken',
    SupportMessage: 'SupportMessage',
    AuditEvent: 'AuditEvent',
    DevMail: 'DevMail',
    Plan: 'Plan',
    Subscription: 'Subscription',
    UsageRecord: 'UsageRecord',
    UpgradeRequest: 'UpgradeRequest',
    SubscriptionEvent: 'SubscriptionEvent',
    PaymentRecord: 'PaymentRecord',
    AnalysisRun: 'AnalysisRun',
    WaterBody: 'WaterBody',
    WaitlistRequest: 'WaitlistRequest',
    RunCell: 'RunCell',
    Notification: 'Notification',
    Report: 'Report',
    ReportShare: 'ReportShare'
};
export const TransactionIsolationLevel = runtime.makeStrictEnum({
    ReadUncommitted: 'ReadUncommitted',
    ReadCommitted: 'ReadCommitted',
    RepeatableRead: 'RepeatableRead',
    Serializable: 'Serializable'
});
export const UserScalarFieldEnum = {
    id: 'id',
    email: 'email',
    fullName: 'fullName',
    isActive: 'isActive',
    isDemo: 'isDemo',
    passwordHash: 'passwordHash',
    role: 'role',
    emailVerifiedAt: 'emailVerifiedAt',
    onboardedAt: 'onboardedAt',
    failedLogins: 'failedLogins',
    lockedUntil: 'lockedUntil',
    deletedAt: 'deletedAt',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const UserPreferenceScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    language: 'language',
    defaultRadiusM: 'defaultRadiusM',
    mapPreferences: 'mapPreferences',
    notificationPreferences: 'notificationPreferences',
    timezone: 'timezone',
    dateFormat: 'dateFormat',
    numberFormat: 'numberFormat',
    theme: 'theme',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const BusinessCategoryScalarFieldEnum = {
    id: 'id',
    name: 'name',
    slug: 'slug',
    parentCategory: 'parentCategory',
    description: 'description',
    competitorCategories: 'competitorCategories',
    driverCategories: 'driverCategories',
    customerSegments: 'customerSegments',
    isTuned: 'isTuned',
    isActive: 'isActive',
    createdAt: 'createdAt'
};
export const BusinessProfileScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    categoryId: 'categoryId',
    name: 'name',
    description: 'description',
    targetCustomers: 'targetCustomers',
    budgetMin: 'budgetMin',
    budgetMax: 'budgetMax',
    currency: 'currency',
    businessSize: 'businessSize',
    locationPreferences: 'locationPreferences',
    additionalRequirements: 'additionalRequirements',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    deletedAt: 'deletedAt'
};
export const ScoringConfigScalarFieldEnum = {
    id: 'id',
    businessCategoryId: 'businessCategoryId',
    ownerId: 'ownerId',
    basedOnId: 'basedOnId',
    isSystem: 'isSystem',
    version: 'version',
    modelVersion: 'modelVersion',
    name: 'name',
    description: 'description',
    totalWeight: 'totalWeight',
    isActive: 'isActive',
    createdAt: 'createdAt'
};
export const ScoringFactorScalarFieldEnum = {
    id: 'id',
    scoringConfigId: 'scoringConfigId',
    factorCode: 'factorCode',
    name: 'name',
    description: 'description',
    weight: 'weight',
    position: 'position',
    normalizationMethod: 'normalizationMethod',
    calculationConfig: 'calculationConfig',
    isRequired: 'isRequired'
};
export const DataSourceScalarFieldEnum = {
    id: 'id',
    name: 'name',
    description: 'description',
    websiteUrl: 'websiteUrl',
    attributionText: 'attributionText',
    licenseName: 'licenseName',
    licenseUrl: 'licenseUrl',
    createdAt: 'createdAt'
};
export const DatasetVersionScalarFieldEnum = {
    id: 'id',
    dataSourceId: 'dataSourceId',
    datasetName: 'datasetName',
    versionLabel: 'versionLabel',
    dataMode: 'dataMode',
    sourceUrl: 'sourceUrl',
    licenseName: 'licenseName',
    licenseUrl: 'licenseUrl',
    geographicCoverage: 'geographicCoverage',
    referenceYear: 'referenceYear',
    publishedAt: 'publishedAt',
    retrievedAt: 'retrievedAt',
    fileFormat: 'fileFormat',
    storageUri: 'storageUri',
    checksumSha256: 'checksumSha256',
    limitations: 'limitations',
    metadata: 'metadata',
    createdAt: 'createdAt'
};
export const GeographicAreaScalarFieldEnum = {
    id: 'id',
    parentAreaId: 'parentAreaId',
    name: 'name',
    areaType: 'areaType',
    code: 'code',
    sourceDatasetVersionId: 'sourceDatasetVersionId',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const SangkatScalarFieldEnum = {
    pcode: 'pcode',
    khanCode: 'khanCode',
    name: 'name',
    nameKm: 'nameKm',
    nisCode: 'nisCode',
    areaKm2: 'areaKm2',
    population: 'population',
    populationYear: 'populationYear',
    mappedPlaces: 'mappedPlaces',
    dataCoverage: 'dataCoverage',
    datasetVersionId: 'datasetVersionId',
    importedAt: 'importedAt'
};
export const PointOfInterestScalarFieldEnum = {
    id: 'id',
    datasetVersionId: 'datasetVersionId',
    sourceElementType: 'sourceElementType',
    sourceElementId: 'sourceElementId',
    name: 'name',
    category: 'category',
    subcategory: 'subcategory',
    sourceTags: 'sourceTags',
    address: 'address',
    sourceUpdatedAt: 'sourceUpdatedAt',
    importedAt: 'importedAt',
    isActive: 'isActive',
    sangkatPcode: 'sangkatPcode',
    khanCode: 'khanCode'
};
export const PopulationGridCellScalarFieldEnum = {
    id: 'id',
    datasetVersionId: 'datasetVersionId',
    cellIdentifier: 'cellIdentifier',
    populationEstimate: 'populationEstimate',
    referenceYear: 'referenceYear',
    resolutionM: 'resolutionM',
    importedAt: 'importedAt'
};
export const RoadSegmentScalarFieldEnum = {
    id: 'id',
    datasetVersionId: 'datasetVersionId',
    sourceElementType: 'sourceElementType',
    sourceElementId: 'sourceElementId',
    name: 'name',
    roadType: 'roadType',
    sourceTags: 'sourceTags',
    importedAt: 'importedAt'
};
export const ImportJobScalarFieldEnum = {
    id: 'id',
    datasetVersionId: 'datasetVersionId',
    jobType: 'jobType',
    status: 'status',
    startedAt: 'startedAt',
    completedAt: 'completedAt',
    recordsProcessed: 'recordsProcessed',
    recordsInserted: 'recordsInserted',
    recordsUpdated: 'recordsUpdated',
    recordsFailed: 'recordsFailed',
    errorSummary: 'errorSummary',
    metadata: 'metadata',
    createdAt: 'createdAt'
};
export const ResearchProjectScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    businessProfileId: 'businessProfileId',
    name: 'name',
    description: 'description',
    geographicAreaId: 'geographicAreaId',
    status: 'status',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    archivedAt: 'archivedAt',
    deletedAt: 'deletedAt'
};
export const ResearchNoteScalarFieldEnum = {
    id: 'id',
    projectId: 'projectId',
    userId: 'userId',
    title: 'title',
    content: 'content',
    candidateLocationId: 'candidateLocationId',
    locationAnalysisId: 'locationAnalysisId',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    deletedAt: 'deletedAt'
};
export const DiscoverySearchScalarFieldEnum = {
    id: 'id',
    projectId: 'projectId',
    userId: 'userId',
    businessProfileId: 'businessProfileId',
    geographicAreaId: 'geographicAreaId',
    searchName: 'searchName',
    searchParameters: 'searchParameters',
    radiusM: 'radiusM',
    status: 'status',
    startedAt: 'startedAt',
    completedAt: 'completedAt',
    errorMessage: 'errorMessage',
    createdAt: 'createdAt'
};
export const CandidateLocationScalarFieldEnum = {
    id: 'id',
    discoverySearchId: 'discoverySearchId',
    label: 'label',
    generationMethod: 'generationMethod',
    gridIdentifier: 'gridIdentifier',
    generationMetadata: 'generationMetadata',
    createdAt: 'createdAt'
};
export const SavedLocationScalarFieldEnum = {
    id: 'id',
    projectId: 'projectId',
    candidateLocationId: 'candidateLocationId',
    locationAnalysisId: 'locationAnalysisId',
    label: 'label',
    notes: 'notes',
    createdAt: 'createdAt'
};
export const LocationAnalysisScalarFieldEnum = {
    id: 'id',
    candidateLocationId: 'candidateLocationId',
    discoverySearchId: 'discoverySearchId',
    scoringConfigId: 'scoringConfigId',
    analysisRadiusM: 'analysisRadiusM',
    overallScore: 'overallScore',
    confidenceLevel: 'confidenceLevel',
    analysisStatus: 'analysisStatus',
    analysisMethodVersion: 'analysisMethodVersion',
    analysisSummary: 'analysisSummary',
    analysisRunId: 'analysisRunId',
    rank: 'rank',
    strengths: 'strengths',
    risks: 'risks',
    limitations: 'limitations',
    inputSnapshot: 'inputSnapshot',
    createdAt: 'createdAt',
    completedAt: 'completedAt'
};
export const AnalysisFactorScalarFieldEnum = {
    id: 'id',
    locationAnalysisId: 'locationAnalysisId',
    scoringFactorId: 'scoringFactorId',
    rawValue: 'rawValue',
    normalizedScore: 'normalizedScore',
    weightUsed: 'weightUsed',
    weightedContribution: 'weightedContribution',
    dataStatus: 'dataStatus',
    explanation: 'explanation',
    calculationDetails: 'calculationDetails'
};
export const AnalysisDatasetReferenceScalarFieldEnum = {
    id: 'id',
    locationAnalysisId: 'locationAnalysisId',
    datasetVersionId: 'datasetVersionId',
    usageDescription: 'usageDescription',
    createdAt: 'createdAt'
};
export const LocationComparisonScalarFieldEnum = {
    id: 'id',
    projectId: 'projectId',
    userId: 'userId',
    name: 'name',
    businessProfileId: 'businessProfileId',
    comparisonSummary: 'comparisonSummary',
    comparisonContext: 'comparisonContext',
    createdAt: 'createdAt'
};
export const ComparisonItemScalarFieldEnum = {
    id: 'id',
    comparisonId: 'comparisonId',
    candidateLocationId: 'candidateLocationId',
    locationAnalysisId: 'locationAnalysisId',
    displayOrder: 'displayOrder',
    createdAt: 'createdAt'
};
export const AiConversationScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    projectId: 'projectId',
    businessProfileId: 'businessProfileId',
    candidateLocationId: 'candidateLocationId',
    locationComparisonId: 'locationComparisonId',
    title: 'title',
    contextSnapshot: 'contextSnapshot',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const AiMessageScalarFieldEnum = {
    id: 'id',
    conversationId: 'conversationId',
    role: 'role',
    content: 'content',
    modelName: 'modelName',
    providerName: 'providerName',
    evidenceReferences: 'evidenceReferences',
    status: 'status',
    tokenUsage: 'tokenUsage',
    createdAt: 'createdAt'
};
export const CityReferenceScalarFieldEnum = {
    id: 'id',
    key: 'key',
    modelVersion: 'modelVersion',
    metric: 'metric',
    subcategories: 'subcategories',
    radiusM: 'radiusM',
    datasetVersions: 'datasetVersions',
    sampleSize: 'sampleSize',
    p10: 'p10',
    p50: 'p50',
    p75: 'p75',
    p90: 'p90',
    p98: 'p98',
    n: 'n',
    createdAt: 'createdAt'
};
export const SessionScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    tokenHash: 'tokenHash',
    userAgent: 'userAgent',
    ip: 'ip',
    createdAt: 'createdAt',
    lastSeenAt: 'lastSeenAt',
    expiresAt: 'expiresAt',
    revokedAt: 'revokedAt'
};
export const SecurityEventScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    type: 'type',
    ip: 'ip',
    createdAt: 'createdAt'
};
export const EmailTokenScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    purpose: 'purpose',
    tokenHash: 'tokenHash',
    newEmail: 'newEmail',
    expiresAt: 'expiresAt',
    usedAt: 'usedAt',
    createdAt: 'createdAt'
};
export const SupportMessageScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    kind: 'kind',
    subject: 'subject',
    message: 'message',
    rating: 'rating',
    context: 'context',
    status: 'status',
    adminNote: 'adminNote',
    handledById: 'handledById',
    handledAt: 'handledAt',
    createdAt: 'createdAt'
};
export const AuditEventScalarFieldEnum = {
    id: 'id',
    actorId: 'actorId',
    actorEmail: 'actorEmail',
    action: 'action',
    targetType: 'targetType',
    targetId: 'targetId',
    details: 'details',
    createdAt: 'createdAt'
};
export const DevMailScalarFieldEnum = {
    id: 'id',
    toEmail: 'toEmail',
    subject: 'subject',
    body: 'body',
    link: 'link',
    createdAt: 'createdAt'
};
export const PlanScalarFieldEnum = {
    id: 'id',
    code: 'code',
    name: 'name',
    description: 'description',
    monthlyAnalysisQuota: 'monthlyAnalysisQuota',
    maxCompareSites: 'maxCompareSites',
    monthlyPrice: 'monthlyPrice',
    yearlyPrice: 'yearlyPrice',
    currency: 'currency',
    customPricing: 'customPricing',
    graceDays: 'graceDays',
    features: 'features',
    isRequestable: 'isRequestable',
    sortOrder: 'sortOrder',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const SubscriptionScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    planId: 'planId',
    status: 'status',
    startsAt: 'startsAt',
    expiresAt: 'expiresAt',
    createdAt: 'createdAt',
    billingPeriod: 'billingPeriod',
    agreedPrice: 'agreedPrice',
    currency: 'currency',
    paymentStatus: 'paymentStatus',
    graceDays: 'graceDays',
    cancelAtPeriodEnd: 'cancelAtPeriodEnd',
    activatedById: 'activatedById',
    activatedAt: 'activatedAt',
    requestId: 'requestId'
};
export const UsageRecordScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    kind: 'kind',
    status: 'status',
    periodStart: 'periodStart',
    refId: 'refId',
    createdAt: 'createdAt',
    settledAt: 'settledAt'
};
export const UpgradeRequestScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    requestedPlanId: 'requestedPlanId',
    message: 'message',
    type: 'type',
    billingPeriod: 'billingPeriod',
    organization: 'organization',
    expectedUsage: 'expectedUsage',
    userCount: 'userCount',
    requirements: 'requirements',
    assignedToId: 'assignedToId',
    internalNote: 'internalNote',
    agreedPrice: 'agreedPrice',
    currency: 'currency',
    updatedAt: 'updatedAt',
    status: 'status',
    decidedById: 'decidedById',
    decidedAt: 'decidedAt',
    decisionNote: 'decisionNote',
    createdAt: 'createdAt'
};
export const SubscriptionEventScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    subscriptionId: 'subscriptionId',
    type: 'type',
    actorId: 'actorId',
    data: 'data',
    createdAt: 'createdAt'
};
export const PaymentRecordScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    subscriptionId: 'subscriptionId',
    requestId: 'requestId',
    amount: 'amount',
    currency: 'currency',
    status: 'status',
    method: 'method',
    reference: 'reference',
    paidAt: 'paidAt',
    recordedById: 'recordedById',
    verifiedById: 'verifiedById',
    verifiedAt: 'verifiedAt',
    note: 'note',
    createdAt: 'createdAt'
};
export const AnalysisRunScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    businessProfileId: 'businessProfileId',
    name: 'name',
    kind: 'kind',
    status: 'status',
    step: 'step',
    inputs: 'inputs',
    bestScore: 'bestScore',
    errorMessage: 'errorMessage',
    stage: 'stage',
    progress: 'progress',
    startedAt: 'startedAt',
    heartbeatAt: 'heartbeatAt',
    cancelRequested: 'cancelRequested',
    attempts: 'attempts',
    usageRecordId: 'usageRecordId',
    discoverySearchId: 'discoverySearchId',
    summary: 'summary',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    completedAt: 'completedAt',
    deletedAt: 'deletedAt'
};
export const WaterBodyScalarFieldEnum = {
    id: 'id',
    datasetVersionId: 'datasetVersionId',
    sourceElementType: 'sourceElementType',
    sourceElementId: 'sourceElementId',
    name: 'name',
    waterType: 'waterType',
    sourceTags: 'sourceTags',
    importedAt: 'importedAt'
};
export const WaitlistRequestScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    cityCode: 'cityCode',
    createdAt: 'createdAt'
};
export const RunCellScalarFieldEnum = {
    runId: 'runId',
    cellIndex: 'cellIndex',
    lng: 'lng',
    lat: 'lat',
    population: 'population',
    target: 'target',
    competition: 'competition',
    accessibility: 'accessibility',
    facilities: 'facilities',
    score: 'score',
    residents: 'residents',
    competitors: 'competitors',
    magnets: 'magnets',
    commercialPlaces: 'commercialPlaces',
    busStops: 'busStops',
    roadLengthM: 'roadLengthM',
    roadDistanceM: 'roadDistanceM',
    khanCode: 'khanCode',
    sangkatPcode: 'sangkatPcode'
};
export const NotificationScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    type: 'type',
    runId: 'runId',
    data: 'data',
    dedupeKey: 'dedupeKey',
    readAt: 'readAt',
    createdAt: 'createdAt'
};
export const ReportScalarFieldEnum = {
    id: 'id',
    userId: 'userId',
    runId: 'runId',
    version: 'version',
    title: 'title',
    data: 'data',
    createdAt: 'createdAt'
};
export const ReportShareScalarFieldEnum = {
    id: 'id',
    reportId: 'reportId',
    tokenHash: 'tokenHash',
    createdAt: 'createdAt',
    revokedAt: 'revokedAt',
    viewCount: 'viewCount',
    lastViewedAt: 'lastViewedAt'
};
export const SortOrder = {
    asc: 'asc',
    desc: 'desc'
};
export const JsonNullValueInput = {
    JsonNull: JsonNull
};
export const NullableJsonNullValueInput = {
    DbNull: DbNull,
    JsonNull: JsonNull
};
export const QueryMode = {
    default: 'default',
    insensitive: 'insensitive'
};
export const NullsOrder = {
    first: 'first',
    last: 'last'
};
export const JsonNullValueFilter = {
    DbNull: DbNull,
    JsonNull: JsonNull,
    AnyNull: AnyNull
};
export const defineExtension = runtime.Extensions.defineExtension;
//# sourceMappingURL=prismaNamespace.js.map