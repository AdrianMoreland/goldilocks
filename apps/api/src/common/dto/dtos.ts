import {
    ActivityBatchSchema,
    AnalyticsQuerySchema,
    ManagementFiguresQuerySchema,
    PriceOnDateQuerySchema,
    MarketEventInputSchema,
    CompanyQuoteTemplateSchema,
    MessageTemplateInputSchema,
    SaveRuleDraftSchema,
    PublishRuleDraftSchema,
    HeldCutoffSchema,
    ReplyStyleSchema,
    MarkNotificationsReadSchema,
    CreatePriceAlertSchema,
    CreateCompetitorNoteSchema,
    UserPreferencesSchema,
    InviteUserRequestSchema,
    SetOverridesRequestSchema,
    UpdatePermissionMatrixRequestSchema,
    UpdateUserRequestSchema,
    AiFeedbackRequestSchema,
    AiUnansweredQuerySchema,
    MessageResponseSchema,
    RawSpotPriceSchema,
    AcceptInviteRequestSchema,
    LoginRequestSchema,
    LoginResponseSchema,
    RefreshRequestSchema,
    AdminLogsQuerySchema,
    AuditQuerySchema,
    ErrorLogQuerySchema,
    FetchLogQuerySchema,
    HealthFetchHistoryQuerySchema,
    HealthHistoryQuerySchema,
    DbRowsQuerySchema,
    BackfillHistoryQuerySchema,
    SessionUserSchema,
    CreateUserRequestSchema,
    SetUserBranchRequestSchema,
    UiSettingsSchema,
    SetKbVisibilityRequestSchema,
    BranchSchema,
    MarketModeStateSchema,
    RoadmapQueueAppendedSchema,
    RoadmapQueueFiledRequestSchema,
    RoadmapQueueFiledResultSchema,
    RoadmapQueueListSchema,
    RoadmapQueueRequestSchema,
    RoadmapScopeRefreshSchema,
    RoadmapScopeSchema,
    UpdateMarketModeRequestSchema,
    MarketAdjustmentsSchema,
    UpdateMarketAdjustmentsRequestSchema,
    CreateBranchRequestSchema,
    UpdateBranchRequestSchema,
    CreateStocktakeRequestSchema,
    UpdateStocktakeRequestSchema,
    ImportJournalRequestSchema,
    UpdateStocktakeLineRequestSchema,
    CreateDiscrepancyRequestSchema,
    UpdateDiscrepancyRequestSchema,
    LinkBcItemRequestSchema,
    AddBarRequestSchema,
    UpdateBarRequestSchema,
    ImportPhysicalRequestSchema,
    AddCoinRequestSchema,
    UpdateCoinRequestSchema,
    CarryForwardRequestSchema,
    CreateCustomerOrderRequestSchema,
    RecordStepRequestSchema,
    SaveHandoverRequestSchema,
    SetCollectionCheckRequestSchema,
    UpdateCustomerOrderRequestSchema,
    AddEvidenceRequestSchema,
    ImportCustomerOrdersRequestSchema,
    TradesheetImportRequestSchema,
    TradesheetLotsQuerySchema,
    TradesheetSalesQuerySchema,
    WorkbookChunkRequestSchema,
    BcAwaitingRequestSchema,
    BcHistoryRequestSchema,
    ItemTraceQuerySchema,
    RecordSearchRequestSchema,
    CertificateLookupRequestSchema,
    CertificateReadySchema,
    RecapLookupRequestSchema,
    RecapReadySchema,
    CorrectionRequestSchema,
    LinkDecisionRequestSchema,
    CreateSalesProductRequestSchema,
    BcSalesProductsApplyRequestSchema,
    MapAliasRequestSchema,
    SettleNamesRequestSchema,
    ApplyPerMetalRequestSchema,
    RelinkRequestSchema,
    NameSuggestionAcceptRequestSchema,
    NameSuggestionDecisionRequestSchema,
    FetchAttemptSchema,
    ClientErrorReportBatchSchema,
    FetchMetricsSchema,
    RecalculateOverridesSchema,
    HistoricCloseQuerySchema,
    UpdateStockRequestSchema,
    KbDocumentListResponseSchema,
    KbDocumentSchema,
    UpdateKbDocumentRequestSchema,
    SetKbStatusRequestSchema,
    AskRequestSchema,
    AskResponseSchema,
    AiStatusSchema,
    DbInsertRequestSchema,
    DbUpdateRequestSchema,
    DbDeleteQuerySchema,
    NotebookContactLookupSchema,
    NotebookCustomerLookupSchema,
    NotebookHandOverSchema,
    NotebookStockRequestSchema,
    NotebookNoteCreateSchema,
    NotebookNoteUpdateSchema,
    NotebookQuoteCreateSchema,
    NotebookRepriceRequestSchema,
    NotebookSearchRequestSchema,
    NotebookTaskUpdateSchema,
} from '@goldilocks/shared-types';
import {
    ApiSuccessResponseSchema,
    MarketDataResponseSchema,
    SpotStatusResponseSchema,
    CreateProductDtoSchema,
    CreateSpotPriceDtoSchema,
    HealthCheckSchema,
    ProductSchema,
    SpotPriceSchema,
    UpdateProductFullDtoSchema,
    UpdateShopDescriptionSchema,
    TradeBootstrapResponseSchema,
    TradeCartRequestSchema,
    TradeCartResponseSchema,
    MeltCalculatorRequestSchema,
    MeltCalculatorResponseSchema,
    ProfitAnalysisRequestSchema,
    ProfitAnalysisResponseSchema,
    PortfolioBuildRequestSchema,
    PortfolioBuildResponseSchema,
} from '@goldilocks/shared-types';
import {
    AdjustLiveStockRequestSchema,
    CreateLiveStockLineRequestSchema,
    AddLiveStockBarRequestSchema,
    SetLiveStockBarStatusRequestSchema,
    TransferLiveStockRequestSchema,
    LowThresholdRequestSchema,
    LinkLiveStockBranchRequestSchema,
    LiveBaselineRequestSchema,
    ResolveSheetApplicationRequestSchema,
} from '@goldilocks/shared-types';
import { createDto } from './dto-generator';

// ============================================================================
// AUTHENTICATION DTOs
// ============================================================================

export class LoginRequestDto extends createDto(
    LoginRequestSchema,
    'LoginRequestDto',
) {}

export class AcceptInviteRequestDto extends createDto(
    AcceptInviteRequestSchema,
    'AcceptInviteRequestDto',
) {}

export class LoginResponseDto extends createDto(
    LoginResponseSchema,
    'LoginResponseDto',
) {}

export class SessionUserDto extends createDto(
    SessionUserSchema,
    'SessionUserDto',
) {}

export class UiSettingsRequestDto extends createDto(
    UiSettingsSchema,
    'UiSettingsRequestDto',
) {}

export class SetUserBranchRequestDto extends createDto(
    SetUserBranchRequestSchema,
    'SetUserBranchRequestDto',
) {}

export class SetKbVisibilityRequestDto extends createDto(
    SetKbVisibilityRequestSchema,
    'SetKbVisibilityRequestDto',
) {}

export class CreateUserRequestDto extends createDto(
    CreateUserRequestSchema,
    'CreateUserRequestDto',
) {}

/** Message response DTO - contains success/info messages */
export class MessageResponseDto extends createDto(
    ApiSuccessResponseSchema(MessageResponseSchema),
    'MessageResponseDto',
) {}

// ============================================================================
// HEALTH DTOs
// ============================================================================

/** Health check response DTO */
export class HealthCheckDto extends createDto(
    HealthCheckSchema,
    'HealthCheckDto',
) {}

// ============================================================================
// SPOT PRICE DTOs
// ============================================================================

export class RawSpotPriceResponseDto extends createDto(
    RawSpotPriceSchema,
    'RawSpotPriceResponseDto',
) {}

export class SpotPriceResponseDto extends createDto(
    SpotPriceSchema,
    'SpotPriceResponseDto',
) {}

export class CreateSpotPriceDto extends createDto(
    CreateSpotPriceDtoSchema,
    'CreateSpotPriceDto',
) {}

// ============================================================================
// PRODUCT DTOs
// ============================================================================

export class CreateProductDto extends createDto(
    CreateProductDtoSchema,
    'CreateProductDto',
) {}

export class ProductResponseDto extends createDto(
    ProductSchema,
    'ProductResponseDto',
) {}

export class UpdateProductDto extends createDto(
    UpdateProductFullDtoSchema,
    'UpdateProductDto',
) {}

export class UpdateShopDescriptionDto extends createDto(
    UpdateShopDescriptionSchema,
    'UpdateShopDescriptionDto',
) {}

export class UpdateStockRequestDto extends createDto(
    UpdateStockRequestSchema,
    'UpdateStockRequestDto',
) {}

export class SpotStatusResponseDto extends createDto(
    SpotStatusResponseSchema,
    'SpotStatusResponseDto',
) {}

export class MarketDataResponseDto extends createDto(
    MarketDataResponseSchema,
    'MarketDataResponseDto',
) {}

export class RecalculateOverridesDto extends createDto(
    RecalculateOverridesSchema,
    'RecalculateOverridesDto',
) {}

export class RefreshRequestDto extends createDto(
    RefreshRequestSchema,
    'RefreshRequestDto',
) {}

export class AdminLogsQueryDto extends createDto(
    AdminLogsQuerySchema,
    'AdminLogsQueryDto',
) {}

export class AuditQueryDto extends createDto(
    AuditQuerySchema,
    'AuditQueryDto',
) {}

export class ErrorLogQueryDto extends createDto(
    ErrorLogQuerySchema,
    'ErrorLogQueryDto',
) {}

export class FetchLogQueryDto extends createDto(
    FetchLogQuerySchema,
    'FetchLogQueryDto',
) {}

export class HealthHistoryQueryDto extends createDto(
    HealthHistoryQuerySchema,
    'HealthHistoryQueryDto',
) {}

export class HealthFetchHistoryQueryDto extends createDto(
    HealthFetchHistoryQuerySchema,
    'HealthFetchHistoryQueryDto',
) {}

export class DbRowsQueryDto extends createDto(
    DbRowsQuerySchema,
    'DbRowsQueryDto',
) {}

export class BackfillHistoryQueryDto extends createDto(
    BackfillHistoryQuerySchema,
    'BackfillHistoryQueryDto',
) {}

export class HistoricCloseQueryDto extends createDto(
    HistoricCloseQuerySchema,
    'HistoricCloseQueryDto',
) {}

// ============================================================================
// TRADE DTOs
// ============================================================================

export class TradeBootstrapResponseDto extends createDto(
    TradeBootstrapResponseSchema,
    'TradeBootstrapResponseDto',
) {}

export class TradeCartRequestDto extends createDto(
    TradeCartRequestSchema,
    'TradeCartRequestDto',
) {}

export class TradeCartResponseDto extends createDto(
    TradeCartResponseSchema,
    'TradeCartResponseDto',
) {}

export class MeltCalculatorRequestDto extends createDto(
    MeltCalculatorRequestSchema,
    'MeltCalculatorRequestDto',
) {}

export class MeltCalculatorResponseDto extends createDto(
    MeltCalculatorResponseSchema,
    'MeltCalculatorResponseDto',
) {}

// ============================================================================
// PORTFOLIO DTOs
// ============================================================================

export class ProfitAnalysisRequestDto extends createDto(
    ProfitAnalysisRequestSchema,
    'ProfitAnalysisRequestDto',
) {}

export class ProfitAnalysisResponseDto extends createDto(
    ProfitAnalysisResponseSchema,
    'ProfitAnalysisResponseDto',
) {}

export class PortfolioBuildRequestDto extends createDto(
    PortfolioBuildRequestSchema,
    'PortfolioBuildRequestDto',
) {}

export class PortfolioBuildResponseDto extends createDto(
    PortfolioBuildResponseSchema,
    'PortfolioBuildResponseDto',
) {}

// ============================================================================
// BRANCH DTOs
// ============================================================================

export class BranchResponseDto extends createDto(
    BranchSchema,
    'BranchResponseDto',
) {}

export class CreateBranchRequestDto extends createDto(
    CreateBranchRequestSchema,
    'CreateBranchRequestDto',
) {}

export class UpdateBranchRequestDto extends createDto(
    UpdateBranchRequestSchema,
    'UpdateBranchRequestDto',
) {}

// ============================================================================
// FETCH ATTEMPT / SYSTEM STATUS DTOs
// ============================================================================

export class FetchAttemptResponseDto extends createDto(
    FetchAttemptSchema,
    'FetchAttemptResponseDto',
) {}

export class FetchMetricsResponseDto extends createDto(
    FetchMetricsSchema,
    'FetchMetricsResponseDto',
) {}

// ============================================================================
// ERROR LOG DTOs
// ============================================================================

export class ClientErrorReportBatchDto extends createDto(
    ClientErrorReportBatchSchema,
    'ClientErrorReportBatchDto',
) {}

// ============================================================================
// KNOWLEDGE CENTER DTOs
// ============================================================================

export class KbDocumentListResponseDto extends createDto(
    KbDocumentListResponseSchema,
    'KbDocumentListResponseDto',
) {}

export class KbDocumentDto extends createDto(
    KbDocumentSchema,
    'KbDocumentDto',
) {}

export class UpdateKbDocumentRequestDto extends createDto(
    UpdateKbDocumentRequestSchema,
    'UpdateKbDocumentRequestDto',
) {}

export class SetKbStatusRequestDto extends createDto(
    SetKbStatusRequestSchema,
    'SetKbStatusRequestDto',
) {}

// ============================================================================
// AI ASSISTANT DTOs
// ============================================================================

export class AskRequestDto extends createDto(
    AskRequestSchema,
    'AskRequestDto',
) {}

export class AskResponseDto extends createDto(
    AskResponseSchema,
    'AskResponseDto',
) {}

export class AiStatusDto extends createDto(AiStatusSchema, 'AiStatusDto') {}

// ============================================================================
// ADMIN CONSOLE DTOs
// ============================================================================

export class DbInsertRequestDto extends createDto(
    DbInsertRequestSchema,
    'DbInsertRequestDto',
) {}

export class DbUpdateRequestDto extends createDto(
    DbUpdateRequestSchema,
    'DbUpdateRequestDto',
) {}

export class DbDeleteQueryDto extends createDto(
    DbDeleteQuerySchema,
    'DbDeleteQueryDto',
) {}

export class MarketModeStateDto extends createDto(
    MarketModeStateSchema,
    'MarketModeStateDto',
) {}

export class UpdateMarketModeRequestDto extends createDto(
    UpdateMarketModeRequestSchema,
    'UpdateMarketModeRequestDto',
) {}

export class MarketAdjustmentsDto extends createDto(
    MarketAdjustmentsSchema,
    'MarketAdjustmentsDto',
) {}

export class UpdateMarketAdjustmentsRequestDto extends createDto(
    UpdateMarketAdjustmentsRequestSchema,
    'UpdateMarketAdjustmentsRequestDto',
) {}

// ============================================================================
// STOCKTAKE DTOs
// ============================================================================

export class CreateStocktakeRequestDto extends createDto(
    CreateStocktakeRequestSchema,
    'CreateStocktakeRequestDto',
) {}

export class UpdateStocktakeRequestDto extends createDto(
    UpdateStocktakeRequestSchema,
    'UpdateStocktakeRequestDto',
) {}

export class ImportJournalRequestDto extends createDto(
    ImportJournalRequestSchema,
    'ImportJournalRequestDto',
) {}

export class UpdateStocktakeLineRequestDto extends createDto(
    UpdateStocktakeLineRequestSchema,
    'UpdateStocktakeLineRequestDto',
) {}

export class CreateDiscrepancyRequestDto extends createDto(
    CreateDiscrepancyRequestSchema,
    'CreateDiscrepancyRequestDto',
) {}

export class UpdateDiscrepancyRequestDto extends createDto(
    UpdateDiscrepancyRequestSchema,
    'UpdateDiscrepancyRequestDto',
) {}

export class LinkBcItemRequestDto extends createDto(
    LinkBcItemRequestSchema,
    'LinkBcItemRequestDto',
) {}

export class AddBarRequestDto extends createDto(
    AddBarRequestSchema,
    'AddBarRequestDto',
) {}

export class UpdateBarRequestDto extends createDto(
    UpdateBarRequestSchema,
    'UpdateBarRequestDto',
) {}

export class ImportPhysicalRequestDto extends createDto(
    ImportPhysicalRequestSchema,
    'ImportPhysicalRequestDto',
) {}

export class AddCoinRequestDto extends createDto(
    AddCoinRequestSchema,
    'AddCoinRequestDto',
) {}

export class UpdateCoinRequestDto extends createDto(
    UpdateCoinRequestSchema,
    'UpdateCoinRequestDto',
) {}

export class CarryForwardRequestDto extends createDto(
    CarryForwardRequestSchema,
    'CarryForwardRequestDto',
) {}

// ============================================================================
// CUSTOMER ORDER DTOs
// ============================================================================

export class CreateCustomerOrderRequestDto extends createDto(
    CreateCustomerOrderRequestSchema,
    'CreateCustomerOrderRequestDto',
) {}

export class UpdateCustomerOrderRequestDto extends createDto(
    UpdateCustomerOrderRequestSchema,
    'UpdateCustomerOrderRequestDto',
) {}

export class AddEvidenceRequestDto extends createDto(
    AddEvidenceRequestSchema,
    'AddEvidenceRequestDto',
) {}

export class ImportCustomerOrdersRequestDto extends createDto(
    ImportCustomerOrdersRequestSchema,
    'ImportCustomerOrdersRequestDto',
) {}

export class TradesheetImportRequestDto extends createDto(
    TradesheetImportRequestSchema,
    'TradesheetImportRequestDto',
) {}

export class TradesheetSalesQueryDto extends createDto(
    TradesheetSalesQuerySchema,
    'TradesheetSalesQueryDto',
) {}

export class TradesheetLotsQueryDto extends createDto(
    TradesheetLotsQuerySchema,
    'TradesheetLotsQueryDto',
) {}

export class WorkbookChunkRequestDto extends createDto(
    WorkbookChunkRequestSchema,
    'WorkbookChunkRequestDto',
) {}

export class RecordStepRequestDto extends createDto(
    RecordStepRequestSchema,
    'RecordStepRequestDto',
) {}

export class SaveHandoverRequestDto extends createDto(
    SaveHandoverRequestSchema,
    'SaveHandoverRequestDto',
) {}

export class BcAwaitingRequestDto extends createDto(
    BcAwaitingRequestSchema,
    'BcAwaitingRequestDto',
) {}

export class BcHistoryRequestDto extends createDto(
    BcHistoryRequestSchema,
    'BcHistoryRequestDto',
) {}

export class ItemTraceQueryDto extends createDto(
    ItemTraceQuerySchema,
    'ItemTraceQueryDto',
) {}

export class LinkDecisionRequestDto extends createDto(
    LinkDecisionRequestSchema,
    'LinkDecisionRequestDto',
) {}

export class CreateSalesProductRequestDto extends createDto(
    CreateSalesProductRequestSchema,
    'CreateSalesProductRequestDto',
) {}

export class BcSalesProductsApplyRequestDto extends createDto(
    BcSalesProductsApplyRequestSchema,
    'BcSalesProductsApplyRequestDto',
) {}

export class MapAliasRequestDto extends createDto(
    MapAliasRequestSchema,
    'MapAliasRequestDto',
) {}

export class ApplyPerMetalRequestDto extends createDto(
    ApplyPerMetalRequestSchema,
    'ApplyPerMetalRequestDto',
) {}

export class RelinkRequestDto extends createDto(
    RelinkRequestSchema,
    'RelinkRequestDto',
) {}

export class SettleNamesRequestDto extends createDto(
    SettleNamesRequestSchema,
    'SettleNamesRequestDto',
) {}

export class NameSuggestionAcceptRequestDto extends createDto(
    NameSuggestionAcceptRequestSchema,
    'NameSuggestionAcceptRequestDto',
) {}

export class NameSuggestionDecisionRequestDto extends createDto(
    NameSuggestionDecisionRequestSchema,
    'NameSuggestionDecisionRequestDto',
) {}

export class RecordSearchRequestDto extends createDto(
    RecordSearchRequestSchema,
    'RecordSearchRequestDto',
) {}

export class RoadmapScopeDto extends createDto(
    RoadmapScopeSchema,
    'RoadmapScopeDto',
) {}

export class RoadmapScopeRefreshDto extends createDto(
    RoadmapScopeRefreshSchema,
    'RoadmapScopeRefreshDto',
) {}

export class RoadmapQueueRequestDto extends createDto(
    RoadmapQueueRequestSchema,
    'RoadmapQueueRequestDto',
) {}

export class RoadmapQueueListDto extends createDto(
    RoadmapQueueListSchema,
    'RoadmapQueueListDto',
) {}

export class RoadmapQueueAppendedDto extends createDto(
    RoadmapQueueAppendedSchema,
    'RoadmapQueueAppendedDto',
) {}

export class RoadmapQueueFiledRequestDto extends createDto(
    RoadmapQueueFiledRequestSchema,
    'RoadmapQueueFiledRequestDto',
) {}

export class RoadmapQueueFiledResultDto extends createDto(
    RoadmapQueueFiledResultSchema,
    'RoadmapQueueFiledResultDto',
) {}

// ============================================================================
// LIVE STOCK DTOs
// ============================================================================

export class AdjustLiveStockRequestDto extends createDto(
    AdjustLiveStockRequestSchema,
    'AdjustLiveStockRequestDto',
) {}

export class CreateLiveStockLineRequestDto extends createDto(
    CreateLiveStockLineRequestSchema,
    'CreateLiveStockLineRequestDto',
) {}

export class AddLiveStockBarRequestDto extends createDto(
    AddLiveStockBarRequestSchema,
    'AddLiveStockBarRequestDto',
) {}

export class SetLiveStockBarStatusRequestDto extends createDto(
    SetLiveStockBarStatusRequestSchema,
    'SetLiveStockBarStatusRequestDto',
) {}

export class TransferLiveStockRequestDto extends createDto(
    TransferLiveStockRequestSchema,
    'TransferLiveStockRequestDto',
) {}

export class LowThresholdRequestDto extends createDto(
    LowThresholdRequestSchema,
    'LowThresholdRequestDto',
) {}

export class LinkLiveStockBranchRequestDto extends createDto(
    LinkLiveStockBranchRequestSchema,
    'LinkLiveStockBranchRequestDto',
) {}

export class LiveBaselineRequestDto extends createDto(
    LiveBaselineRequestSchema,
    'LiveBaselineRequestDto',
) {}

export class ResolveSheetApplicationRequestDto extends createDto(
    ResolveSheetApplicationRequestSchema,
    'ResolveSheetApplicationRequestDto',
) {}

export class AnalyticsQueryDto extends createDto(
    AnalyticsQuerySchema,
    'AnalyticsQueryDto',
) {}

export class PriceOnDateQueryDto extends createDto(
    PriceOnDateQuerySchema,
    'PriceOnDateQueryDto',
) {}

export class MarketEventInputDto extends createDto(
    MarketEventInputSchema,
    'MarketEventInputDto',
) {}

export class AiUnansweredQueryDto extends createDto(
    AiUnansweredQuerySchema,
    'AiUnansweredQueryDto',
) {}

export class AiFeedbackRequestDto extends createDto(
    AiFeedbackRequestSchema,
    'AiFeedbackRequestDto',
) {}

export class ReplyStyleDto extends createDto(
    ReplyStyleSchema,
    'ReplyStyleDto',
) {}

export class UpdateUserRequestDto extends createDto(
    UpdateUserRequestSchema,
    'UpdateUserRequestDto',
) {}

export class SetOverridesRequestDto extends createDto(
    SetOverridesRequestSchema,
    'SetOverridesRequestDto',
) {}

export class UpdatePermissionMatrixRequestDto extends createDto(
    UpdatePermissionMatrixRequestSchema,
    'UpdatePermissionMatrixRequestDto',
) {}

export class InviteUserRequestDto extends createDto(
    InviteUserRequestSchema,
    'InviteUserRequestDto',
) {}

export class UserPreferencesDto extends createDto(
    UserPreferencesSchema,
    'UserPreferencesDto',
) {}

export class CompanyQuoteTemplateDto extends createDto(
    CompanyQuoteTemplateSchema,
    'CompanyQuoteTemplateDto',
) {}

export class MessageTemplateInputDto extends createDto(
    MessageTemplateInputSchema,
    'MessageTemplateInputDto',
) {}

export class SaveRuleDraftDto extends createDto(
    SaveRuleDraftSchema,
    'SaveRuleDraftDto',
) {}

export class PublishRuleDraftDto extends createDto(
    PublishRuleDraftSchema,
    'PublishRuleDraftDto',
) {}

export class MarkNotificationsReadDto extends createDto(
    MarkNotificationsReadSchema,
    'MarkNotificationsReadDto',
) {}

export class HeldCutoffDto extends createDto(
    HeldCutoffSchema,
    'HeldCutoffDto',
) {}

export class ActivityBatchDto extends createDto(
    ActivityBatchSchema,
    'ActivityBatchDto',
) {}

export class CertificateLookupRequestDto extends createDto(
    CertificateLookupRequestSchema,
    'CertificateLookupRequestDto',
) {}

export class CertificateReadyDto extends createDto(
    CertificateReadySchema,
    'CertificateReadyDto',
) {}

export class RecapLookupRequestDto extends createDto(
    RecapLookupRequestSchema,
    'RecapLookupRequestDto',
) {}

export class RecapReadyDto extends createDto(
    RecapReadySchema,
    'RecapReadyDto',
) {}

export class CorrectionRequestDto extends createDto(
    CorrectionRequestSchema,
    'CorrectionRequestDto',
) {}

export class NotebookContactLookupDto extends createDto(
    NotebookContactLookupSchema,
    'NotebookContactLookupDto',
) {}

export class NotebookCustomerLookupDto extends createDto(
    NotebookCustomerLookupSchema,
    'NotebookCustomerLookupDto',
) {}

export class NotebookHandOverDto extends createDto(
    NotebookHandOverSchema,
    'NotebookHandOverDto',
) {}

export class NotebookStockRequestDto extends createDto(
    NotebookStockRequestSchema,
    'NotebookStockRequestDto',
) {}

export class NotebookNoteCreateDto extends createDto(
    NotebookNoteCreateSchema,
    'NotebookNoteCreateDto',
) {}

export class NotebookNoteUpdateDto extends createDto(
    NotebookNoteUpdateSchema,
    'NotebookNoteUpdateDto',
) {}

export class NotebookQuoteCreateDto extends createDto(
    NotebookQuoteCreateSchema,
    'NotebookQuoteCreateDto',
) {}

export class NotebookRepriceRequestDto extends createDto(
    NotebookRepriceRequestSchema,
    'NotebookRepriceRequestDto',
) {}

export class NotebookSearchRequestDto extends createDto(
    NotebookSearchRequestSchema,
    'NotebookSearchRequestDto',
) {}

export class NotebookTaskUpdateDto extends createDto(
    NotebookTaskUpdateSchema,
    'NotebookTaskUpdateDto',
) {}

export class ManagementFiguresQueryDto extends createDto(
    ManagementFiguresQuerySchema,
    'ManagementFiguresQueryDto',
) {}

export class CreatePriceAlertDto extends createDto(
    CreatePriceAlertSchema,
    'CreatePriceAlertDto',
) {}

export class CreateCompetitorNoteDto extends createDto(
    CreateCompetitorNoteSchema,
    'CreateCompetitorNoteDto',
) {}

export class SetCollectionCheckRequestDto extends createDto(
    SetCollectionCheckRequestSchema,
    'SetCollectionCheckRequestDto',
) {}
