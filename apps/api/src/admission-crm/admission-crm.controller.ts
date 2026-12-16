import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  Headers,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { AdmissionCrmCoreService } from './admission-crm-core.service.js';
import { AdmissionCrmEngagementService } from './admission-crm-engagement.service.js';
import { AdmissionCrmOperationsService } from './admission-crm-operations.service.js';
import {
  CreateCrmLeadDto,
  UpdateCrmLeadDto,
  ImportCrmLeadsDto,
  CreateEnquiryFollowupDto,
  UpdateEnquiryFollowupDto,
  CreateCrmActivityDto,
  UpdateCrmActivityDto,
  CreateCrmRawLeadDto,
  UpdateCrmRawLeadDto,
  ImportCrmRawLeadsDto,
  BulkConvertRawLeadsDto,
  CreateCrmSequenceDto,
  UpdateCrmSequenceDto,
  CreateCrmSequenceStepDto,
  UpdateCrmSequenceStepDto,
  EnrollCrmSequenceDto,
  CreateCrmPublisherDto,
  UpdateCrmPublisherDto,
  CreateCrmCampaignDto,
  UpdateCrmCampaignDto,
  DispatchCrmCommunicationDto,
  CreateCrmCallDto,
  UpdateCrmCallDto,
  InitiateIvrCallDto,
  CreateCrmWorkflowDto,
  UpdateCrmWorkflowDto,
  CreateCrmQueryDto,
  UpdateCrmQueryDto,
  AnswerCrmQueryDto,
  CreateCrmApplicationDto,
  UpdateCrmApplicationDto,
  CreateAdmissionOfferDto,
  UpdateAdmissionOfferDto,
  DecideAdmissionOfferDto,
  CreateCrmEvaluationRoundDto,
  UpdateCrmEvaluationRoundDto,
  UpsertCrmEvaluationScoreDto,
  ConvertLeadToStudentDto,
  VerifyCrmChallanDto,
  CreateCrmReportDefinitionDto,
  UpdateCrmReportDefinitionDto,
  RunCrmReportDto,
  CreateCrmTeamDto,
  UpdateCrmTeamDto,
  AddCrmTeamMemberDto,
  CreateCrmAssignmentRuleDto,
  UpdateCrmAssignmentRuleDto,
  UpsertCrmLookupValueDto,
  CreateCrmWebsiteWidgetDto,
  UpdateCrmWebsiteWidgetDto,
  SubmitCrmWidgetLeadDto,
  UpdateCrmModuleSettingsDto,
  UpsertCrmRbacGrantDto,
  UpdateCrmWhatsAppSettingsDto,
  UpsertCrmWhatsAppTemplateDto,
  UpdateCrmPrintTemplateDto,
  PrintCrmDocumentDto,
} from './dto/admission-crm.dto.js';

@ApiTags('Admission CRM')
@ApiBearerAuth()
@RequireModule('admission_crm')
@Controller('admission-crm')
export class AdmissionCrmController {
  constructor(
    private readonly coreService: AdmissionCrmCoreService,
    private readonly engagementService: AdmissionCrmEngagementService,
    private readonly opsService: AdmissionCrmOperationsService
  ) {}

  private getHost(req: Request): string {
    const xDomain = req.headers['x-tenant-domain'];
    if (typeof xDomain === 'string' && xDomain.trim()) return xDomain.trim();
    return req.headers.host || 'demo-auto.localhost';
  }

  // =========================================================================
  // 1. DASHBOARD & FILTER OPTIONS
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Interactive Role-Wise Admission CRM Dashboard with Multi-Select Academic Year Filter' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getDashboard(
    @Query('academic_year_ids') academic_year_ids?: string,
    @Query('role_view') role_view?: string,
    @Query('drill_stage') drill_stage?: string,
    @Query('drill_source') drill_source?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.getDashboard(
      { academic_year_ids, role_view, drill_stage, drill_source },
      user
    );
  }

  @Get('filter-options')
  @ApiOperation({ summary: 'Master options for Admission CRM filters, programmes, sources, funnel stages & counsellors' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getFilterOptions(@CurrentUser() user?: any) {
    return this.coreService.getFilterOptions(user);
  }

  // =========================================================================
  // 2. LEADS (admission_enquiry), FOLLOW-UPS & ACTIVITY TIMELINE
  // =========================================================================

  @Get('leads/import/template')
  @ApiOperation({ summary: 'Download CSV import template for CRM leads' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getLeadImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getLeadImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="crm_leads_import_template.csv"');
    res.send(csv);
  }

  @Post('leads/import')
  @ApiOperation({ summary: 'Bulk import CRM leads with country code auto-apply, duplicate alerts & assignment rules' })
  @RequirePermission('admission_crm.admission_enquiry.create')
  async importLeads(@Body() dto: ImportCrmLeadsDto, @CurrentUser() user?: any) {
    return this.coreService.importLeads(dto, user);
  }

  @Get('leads/export')
  @ApiOperation({ summary: 'Export CRM leads matching on-screen filters as CSV' })
  @RequirePermission('admission_crm.admission_enquiry.export')
  async exportLeads(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.coreService.exportLeads(query, user);
  }

  @Get('leads')
  @ApiOperation({ summary: 'List CRM leads scoped by counsellor/team lead visibility' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async listLeads(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.coreService.listLeads(query, user);
  }

  @Get('leads/:id')
  @ApiOperation({ summary: 'Get CRM lead details with unified communication & activity timeline' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getLead(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.coreService.getLeadWithTimeline(id, user);
  }

  @Post('leads')
  @ApiOperation({ summary: 'Create CRM lead with duplicate detection, owner alert, country code & assignment rule' })
  @RequirePermission('admission_crm.admission_enquiry.create')
  async createLead(@Body() dto: CreateCrmLeadDto, @CurrentUser() user?: any) {
    return this.coreService.createLead(dto, user);
  }

  @Put('leads/:id')
  @ApiOperation({ summary: 'Update CRM lead stage, status, score, verification or counsellor assignment' })
  @RequirePermission('admission_crm.admission_enquiry.update')
  async updateLead(@Param('id') id: string, @Body() dto: UpdateCrmLeadDto, @CurrentUser() user?: any) {
    return this.coreService.updateLead(id, dto, user);
  }

  @Delete('leads/:id')
  @ApiOperation({ summary: 'Delete CRM lead' })
  @RequirePermission('admission_crm.admission_enquiry.delete')
  async deleteLead(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.coreService.deleteLead(id, user);
  }

  @Get('followups')
  @ApiOperation({ summary: 'List enquiry follow-ups' })
  @RequirePermission('admission_crm.enquiry_followup.view')
  async listFollowups(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.coreService.listFollowups(query, user);
  }

  @Post('followups')
  @ApiOperation({ summary: 'Schedule enquiry follow-up' })
  @RequirePermission('admission_crm.enquiry_followup.create')
  async createFollowup(@Body() dto: CreateEnquiryFollowupDto, @CurrentUser() user?: any) {
    return this.coreService.createFollowup(dto, user);
  }

  @Put('followups/:id')
  @ApiOperation({ summary: 'Update enquiry follow-up' })
  @RequirePermission('admission_crm.enquiry_followup.update')
  async updateFollowup(@Param('id') id: string, @Body() dto: UpdateEnquiryFollowupDto, @CurrentUser() user?: any) {
    return this.coreService.updateFollowup(id, dto, user);
  }

  @Delete('followups/:id')
  @ApiOperation({ summary: 'Delete enquiry follow-up' })
  @RequirePermission('admission_crm.enquiry_followup.delete')
  async deleteFollowup(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.coreService.deleteFollowup(id, user);
  }

  @Get('activities')
  @ApiOperation({ summary: 'List CRM communication and counselling activities' })
  @RequirePermission('admission_crm.crm_activity.view')
  async listActivities(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.coreService.listActivities(query, user);
  }

  @Post('activities')
  @ApiOperation({ summary: 'Log CRM activity on a lead' })
  @RequirePermission('admission_crm.crm_activity.create')
  async createActivity(@Body() dto: CreateCrmActivityDto, @CurrentUser() user?: any) {
    return this.coreService.createActivity(dto, user);
  }

  @Put('activities/:id')
  @ApiOperation({ summary: 'Update CRM activity' })
  @RequirePermission('admission_crm.crm_activity.update')
  async updateActivity(@Param('id') id: string, @Body() dto: UpdateCrmActivityDto, @CurrentUser() user?: any) {
    return this.coreService.updateActivity(id, dto, user);
  }

  @Delete('activities/:id')
  @ApiOperation({ summary: 'Delete CRM activity' })
  @RequirePermission('admission_crm.crm_activity.delete')
  async deleteActivity(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.coreService.deleteActivity(id, user);
  }

  // =========================================================================
  // 3. RAW LEADS (crm_raw_lead) & META (FACEBOOK) LEAD ADS WEBHOOK
  // =========================================================================

  @Get('raw-leads/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Raw Leads' })
  @RequirePermission('admission_crm.crm_raw_lead.view')
  async getRawLeadImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getRawLeadImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="crm_raw_leads_template.csv"');
    res.send(csv);
  }

  @Post('raw-leads/import')
  @ApiOperation({ summary: 'Bulk import Raw Leads with duplicate handling (flag, skip, update_payload)' })
  @RequirePermission('admission_crm.crm_raw_lead.create')
  async importRawLeads(@Body() dto: ImportCrmRawLeadsDto, @CurrentUser() user?: any) {
    return this.coreService.importRawLeads(dto, user);
  }

  @Post('raw-leads/bulk-convert')
  @ApiOperation({ summary: 'Bulk convert selected Raw Leads into Admission Enquiries' })
  @RequirePermission('admission_crm.crm_raw_lead.update')
  async bulkConvertRawLeads(@Body() dto: BulkConvertRawLeadsDto, @CurrentUser() user?: any) {
    return this.coreService.bulkConvertRawLeads(dto, user);
  }

  @Get('raw-leads/export')
  @ApiOperation({ summary: 'Export Raw Leads matching filters as CSV' })
  @RequirePermission('admission_crm.crm_raw_lead.export')
  async exportRawLeads(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.coreService.exportRawLeads(query, user);
  }

  @Get('raw-leads')
  @ApiOperation({ summary: 'List Raw Leads and recent import jobs' })
  @RequirePermission('admission_crm.crm_raw_lead.view')
  async listRawLeads(@Query() query: Record<string, any>) {
    return this.coreService.listRawLeads(query);
  }

  @Get('raw-leads/:id')
  @ApiOperation({ summary: 'Get Raw Lead details' })
  @RequirePermission('admission_crm.crm_raw_lead.view')
  async getRawLead(@Param('id') id: string) {
    return this.coreService.getRawLead(id);
  }

  @Post('raw-leads')
  @ApiOperation({ summary: 'Create Raw Lead entry' })
  @RequirePermission('admission_crm.crm_raw_lead.create')
  async createRawLead(@Body() dto: CreateCrmRawLeadDto) {
    return this.coreService.createRawLead(dto);
  }

  @Put('raw-leads/:id')
  @ApiOperation({ summary: 'Update Raw Lead' })
  @RequirePermission('admission_crm.crm_raw_lead.update')
  async updateRawLead(@Param('id') id: string, @Body() dto: UpdateCrmRawLeadDto) {
    return this.coreService.updateRawLead(id, dto);
  }

  @Delete('raw-leads/:id')
  @ApiOperation({ summary: 'Delete Raw Lead' })
  @RequirePermission('admission_crm.crm_raw_lead.delete')
  async deleteRawLead(@Param('id') id: string) {
    return this.coreService.deleteRawLead(id);
  }

  @Public()
  @Get('webhooks/meta-lead-ads')
  @ApiOperation({ summary: 'Facebook / Meta Lead Ads webhook hub.challenge verification' })
  async verifyMetaWebhook(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') verifyToken?: string,
    @Query('hub.challenge') challenge?: string,
    @Res() res?: Response
  ) {
    const out = await this.coreService.verifyMetaWebhookChallenge(mode, verifyToken, challenge);
    res?.status(200).send(out);
  }

  @Public()
  @Post('webhooks/meta-lead-ads')
  @ApiOperation({ summary: 'Facebook / Meta Lead Ads verified HMAC-SHA256 webhook into crm_raw_lead' })
  async receiveMetaLeadAdsWebhook(
    @Body() payload: Record<string, any>,
    @Headers('x-hub-signature-256') signature?: string
  ) {
    return this.coreService.handleMetaLeadAdsWebhook(payload, signature);
  }

  // =========================================================================
  // 4. DRIP LEAD MARKETING (crm_sequence, crm_sequence_step, crm_sequence_enrollment)
  // =========================================================================

  @Get('sequences/export')
  @ApiOperation({ summary: 'Export Drip Marketing Sequences as CSV' })
  @RequirePermission('admission_crm.crm_sequence.export')
  async exportSequences(@CurrentUser() user?: any) {
    return this.engagementService.exportSequences(user);
  }

  @Post('sequences/run-due')
  @ApiOperation({ summary: 'Execute due drip sequence steps and dispatch messages' })
  @RequirePermission('admission_crm.crm_sequence.update')
  async runDueSequences(@CurrentUser() user?: any) {
    return this.engagementService.runDueSequenceSteps(user);
  }

  @Get('sequences')
  @ApiOperation({ summary: 'List Drip Lead Marketing sequences, steps & active enrollments' })
  @RequirePermission('admission_crm.crm_sequence.view')
  async listSequences(@Query() query: Record<string, any>) {
    return this.engagementService.listSequences(query);
  }

  @Get('sequences/:id')
  @ApiOperation({ summary: 'Get Drip sequence details' })
  @RequirePermission('admission_crm.crm_sequence.view')
  async getSequence(@Param('id') id: string) {
    return this.engagementService.getSequence(id);
  }

  @Post('sequences')
  @ApiOperation({ summary: 'Create Drip marketing sequence' })
  @RequirePermission('admission_crm.crm_sequence.create')
  async createSequence(@Body() dto: CreateCrmSequenceDto) {
    return this.engagementService.createSequence(dto);
  }

  @Put('sequences/:id')
  @ApiOperation({ summary: 'Update Drip marketing sequence' })
  @RequirePermission('admission_crm.crm_sequence.update')
  async updateSequence(@Param('id') id: string, @Body() dto: UpdateCrmSequenceDto) {
    return this.engagementService.updateSequence(id, dto);
  }

  @Delete('sequences/:id')
  @ApiOperation({ summary: 'Delete Drip marketing sequence' })
  @RequirePermission('admission_crm.crm_sequence.delete')
  async deleteSequence(@Param('id') id: string) {
    return this.engagementService.deleteSequence(id);
  }

  @Post('sequence-steps')
  @ApiOperation({ summary: 'Add or update Drip sequence step' })
  @RequirePermission('admission_crm.crm_sequence_step.create')
  async createSequenceStep(@Body() dto: CreateCrmSequenceStepDto) {
    return this.engagementService.createSequenceStep(dto);
  }

  @Put('sequence-steps/:id')
  @ApiOperation({ summary: 'Update Drip sequence step' })
  @RequirePermission('admission_crm.crm_sequence_step.update')
  async updateSequenceStep(@Param('id') id: string, @Body() dto: UpdateCrmSequenceStepDto) {
    return this.engagementService.updateSequenceStep(id, dto);
  }

  @Delete('sequence-steps/:id')
  @ApiOperation({ summary: 'Delete Drip sequence step' })
  @RequirePermission('admission_crm.crm_sequence_step.delete')
  async deleteSequenceStep(@Param('id') id: string) {
    return this.engagementService.deleteSequenceStep(id);
  }

  @Post('sequence-enrollments')
  @ApiOperation({ summary: 'Enroll lead(s) into a Drip sequence' })
  @RequirePermission('admission_crm.crm_sequence_enrollment.create')
  async enrollInSequence(@Body() dto: EnrollCrmSequenceDto) {
    return this.engagementService.enrollInSequence(dto);
  }

  @Post('sequence-enrollments/:sequenceId/:enquiryId/stop')
  @ApiOperation({ summary: 'Stop an active Drip sequence enrollment' })
  @RequirePermission('admission_crm.crm_sequence_enrollment.update')
  async stopEnrollment(@Param('sequenceId') sequenceId: string, @Param('enquiryId') enquiryId: string) {
    return this.engagementService.stopSequenceEnrollment(sequenceId, enquiryId);
  }

  // =========================================================================
  // 5. PUBLISHERS & CONSULTANCY (crm_publisher)
  // =========================================================================

  @Get('publishers/export')
  @ApiOperation({ summary: 'Export Publishers & Consultancy Lead Quality Analysis as CSV' })
  @RequirePermission('admission_crm.crm_publisher.export')
  async exportPublishers(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.exportPublishers(query, user);
  }

  @Get('publishers')
  @ApiOperation({ summary: 'List Publishers with Verified Leads % and Lead Quality & Conversion Analysis' })
  @RequirePermission('admission_crm.crm_publisher.view')
  async listPublishers(@Query() query: Record<string, any>) {
    return this.engagementService.listPublishers(query);
  }

  @Get('consultancies')
  @ApiOperation({ summary: 'List Education Consultancies & Admission Agents with Commission Analytics' })
  @RequirePermission('admission_crm.crm_publisher.view')
  async listConsultancies(@Query() query: Record<string, any>) {
    return this.engagementService.listPublishers({ ...query, consultancy_only: true });
  }

  @Get('publishers/:id')
  @ApiOperation({ summary: 'Get Publisher or Consultancy by ID' })
  @RequirePermission('admission_crm.crm_publisher.view')
  async getPublisher(@Param('id') id: string) {
    return this.engagementService.getPublisher(id);
  }

  @Post('publishers')
  @ApiOperation({ summary: 'Create Publisher or Education Consultancy' })
  @RequirePermission('admission_crm.crm_publisher.create')
  async createPublisher(@Body() dto: CreateCrmPublisherDto) {
    return this.engagementService.createPublisher(dto);
  }

  @Put('publishers/:id')
  @ApiOperation({ summary: 'Update Publisher or Consultancy' })
  @RequirePermission('admission_crm.crm_publisher.update')
  async updatePublisher(@Param('id') id: string, @Body() dto: UpdateCrmPublisherDto) {
    return this.engagementService.updatePublisher(id, dto);
  }

  @Delete('publishers/:id')
  @ApiOperation({ summary: 'Delete Publisher or Consultancy' })
  @RequirePermission('admission_crm.crm_publisher.delete')
  async deletePublisher(@Param('id') id: string) {
    return this.engagementService.deletePublisher(id);
  }

  // =========================================================================
  // 6. APPLICATIONS & POST APPLICATION OFFERS (form_response, admission_offer)
  // =========================================================================

  @Get('applications/export')
  @ApiOperation({ summary: 'Export CRM Applications as CSV' })
  @RequirePermission('admission_crm.admission_offer.export')
  async exportApplications(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.opsService.exportApplications(query, user);
  }

  @Get('applications')
  @ApiOperation({ summary: 'List CRM Applications with multi-programme preferences & evaluation scores' })
  @RequirePermission('admission_crm.admission_offer.view')
  async listApplications(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.opsService.listApplications(query, user);
  }

  @Post('applications')
  @ApiOperation({ summary: 'Submit CRM Application supporting multiple programme preferences' })
  @RequirePermission('admission_crm.admission_offer.create')
  async createApplication(@Body() dto: CreateCrmApplicationDto, @CurrentUser() user?: any) {
    return this.opsService.createApplication(dto, user);
  }

  @Put('applications/:id')
  @ApiOperation({ summary: 'Update CRM Application status or programme preferences' })
  @RequirePermission('admission_crm.admission_offer.update')
  async updateApplication(@Param('id') id: string, @Body() dto: UpdateCrmApplicationDto) {
    return this.opsService.updateApplication(id, dto);
  }

  @Get('offers/export')
  @ApiOperation({ summary: 'Export Post-Application Admission Offers as CSV' })
  @RequirePermission('admission_crm.admission_offer.export')
  async exportOffers(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.opsService.exportOffers(query, user);
  }

  @Get('offers')
  @ApiOperation({ summary: 'List Post-Application Admission Offers' })
  @RequirePermission('admission_crm.admission_offer.view')
  async listOffers(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.opsService.listOffers(query, user);
  }

  @Get('offers/:id')
  @ApiOperation({ summary: 'Get Admission Offer details' })
  @RequirePermission('admission_crm.admission_offer.view')
  async getOffer(@Param('id') id: string) {
    return this.opsService.getOffer(id);
  }

  @Post('offers')
  @ApiOperation({ summary: 'Issue Post-Application Admission Offer' })
  @RequirePermission('admission_crm.admission_offer.create')
  async createOffer(@Body() dto: CreateAdmissionOfferDto, @CurrentUser() user?: any) {
    return this.opsService.createOffer(dto, user);
  }

  @Put('offers/:id')
  @ApiOperation({ summary: 'Update Admission Offer' })
  @RequirePermission('admission_crm.admission_offer.update')
  async updateOffer(@Param('id') id: string, @Body() dto: UpdateAdmissionOfferDto) {
    return this.opsService.updateOffer(id, dto);
  }

  @Post('offers/:id/verify-identity')
  @ApiOperation({ summary: 'Verify candidate identity on Admission Offer' })
  @RequirePermission('admission_crm.admission_offer.update')
  async verifyOfferIdentity(@Param('id') id: string) {
    return this.opsService.verifyOfferIdentity(id);
  }

  @Post('offers/:id/decision')
  @ApiOperation({ summary: 'Approve, accept, withdraw or expire Admission Offer' })
  @RequirePermission('admission_crm.admission_offer.approve')
  async decideOffer(@Param('id') id: string, @Body() dto: DecideAdmissionOfferDto, @CurrentUser() user?: any) {
    return this.opsService.decideOffer(id, dto, user);
  }

  @Delete('offers/:id')
  @ApiOperation({ summary: 'Delete Admission Offer' })
  @RequirePermission('admission_crm.admission_offer.delete')
  async deleteOffer(@Param('id') id: string) {
    return this.opsService.deleteOffer(id);
  }

  // =========================================================================
  // 7. COMMUNICATION HUB, AD CAMPAIGNS, IVR CALLS, WORKFLOWS, QUERIES
  // =========================================================================

  @Get('communication-hub')
  @ApiOperation({ summary: 'Get Communication Hub messages, templates, and Email/SMS/WhatsApp accounts' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getCommunicationHub(@Query() query: Record<string, any>) {
    return this.engagementService.getCommunicationHub(query);
  }

  @Post('communication-hub/dispatch')
  @ApiOperation({ summary: 'Send Email (Resend), DLT SMS (Twilio) or WhatsApp to CRM leads' })
  @RequirePermission('admission_crm.crm_activity.create')
  async dispatchCommunication(@Body() dto: DispatchCrmCommunicationDto, @CurrentUser() user?: any) {
    return this.engagementService.dispatchCommunication(dto, user);
  }

  @Get('campaigns/export')
  @ApiOperation({ summary: 'Export Ad Campaigns as CSV' })
  @RequirePermission('admission_crm.crm_campaign.export')
  async exportCampaigns(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.exportCampaigns(query, user);
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'List Ad Campaigns with CPL & conversion metrics' })
  @RequirePermission('admission_crm.crm_campaign.view')
  async listCampaigns(@Query() query: Record<string, any>) {
    return this.engagementService.listCampaigns(query);
  }

  @Get('campaigns/:id')
  @ApiOperation({ summary: 'Get Ad Campaign details' })
  @RequirePermission('admission_crm.crm_campaign.view')
  async getCampaign(@Param('id') id: string) {
    return this.engagementService.getCampaign(id);
  }

  @Post('campaigns')
  @ApiOperation({ summary: 'Create Ad Campaign' })
  @RequirePermission('admission_crm.crm_campaign.create')
  async createCampaign(@Body() dto: CreateCrmCampaignDto) {
    return this.engagementService.createCampaign(dto);
  }

  @Put('campaigns/:id')
  @ApiOperation({ summary: 'Update Ad Campaign' })
  @RequirePermission('admission_crm.crm_campaign.update')
  async updateCampaign(@Param('id') id: string, @Body() dto: UpdateCrmCampaignDto) {
    return this.engagementService.updateCampaign(id, dto);
  }

  @Delete('campaigns/:id')
  @ApiOperation({ summary: 'Delete Ad Campaign' })
  @RequirePermission('admission_crm.crm_campaign.delete')
  async deleteCampaign(@Param('id') id: string) {
    return this.engagementService.deleteCampaign(id);
  }

  @Get('calls/export')
  @ApiOperation({ summary: 'Export IVR Call logs as CSV' })
  @RequirePermission('admission_crm.crm_call.export')
  async exportCalls(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.exportCalls(query, user);
  }

  @Post('calls/initiate')
  @ApiOperation({ summary: 'IVR Calling (Mobile App & Click-to-Call) outbound counsellor call' })
  @RequirePermission('admission_crm.crm_call.create')
  async initiateCall(@Body() dto: InitiateIvrCallDto, @CurrentUser() user?: any) {
    return this.engagementService.initiateMobileIvrCall(dto, user);
  }

  @Get('calls')
  @ApiOperation({ summary: 'IVR Dashboard metrics and counsellor call logs' })
  @RequirePermission('admission_crm.crm_call.view')
  async getIvrDashboard(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.getIvrDashboard(query, user);
  }

  @Post('calls')
  @ApiOperation({ summary: 'Log inbound or outbound IVR call' })
  @RequirePermission('admission_crm.crm_call.create')
  async createCall(@Body() dto: CreateCrmCallDto, @CurrentUser() user?: any) {
    return this.engagementService.createCall(dto, user);
  }

  @Put('calls/:id')
  @ApiOperation({ summary: 'Update IVR call status or recording URL' })
  @RequirePermission('admission_crm.crm_call.update')
  async updateCall(@Param('id') id: string, @Body() dto: UpdateCrmCallDto) {
    return this.engagementService.updateCall(id, dto);
  }

  @Delete('calls/:id')
  @ApiOperation({ summary: 'Delete IVR call log' })
  @RequirePermission('admission_crm.crm_call.delete')
  async deleteCall(@Param('id') id: string) {
    return this.engagementService.deleteCall(id);
  }

  @Get('workflows')
  @ApiOperation({ summary: 'List CRM Workflow Automation rules' })
  @RequirePermission('admission_crm.crm_workflow.view')
  async listWorkflows(@Query('search') search?: string) {
    return this.engagementService.listWorkflows(search);
  }

  @Get('workflows/:id')
  @ApiOperation({ summary: 'Get CRM Workflow details' })
  @RequirePermission('admission_crm.crm_workflow.view')
  async getWorkflow(@Param('id') id: string) {
    return this.engagementService.getWorkflow(id);
  }

  @Post('workflows')
  @ApiOperation({ summary: 'Create CRM Workflow Automation rule' })
  @RequirePermission('admission_crm.crm_workflow.create')
  async createWorkflow(@Body() dto: CreateCrmWorkflowDto) {
    return this.engagementService.createWorkflow(dto);
  }

  @Put('workflows/:id')
  @ApiOperation({ summary: 'Update CRM Workflow Automation rule' })
  @RequirePermission('admission_crm.crm_workflow.update')
  async updateWorkflow(@Param('id') id: string, @Body() dto: UpdateCrmWorkflowDto) {
    return this.engagementService.updateWorkflow(id, dto);
  }

  @Post('workflows/:id/execute')
  @ApiOperation({ summary: 'Execute CRM Workflow Automation batch' })
  @RequirePermission('admission_crm.crm_workflow.update')
  async executeWorkflow(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.engagementService.executeWorkflow(id, user);
  }

  @Delete('workflows/:id')
  @ApiOperation({ summary: 'Delete CRM Workflow Automation rule' })
  @RequirePermission('admission_crm.crm_workflow.delete')
  async deleteWorkflow(@Param('id') id: string) {
    return this.engagementService.deleteWorkflow(id);
  }

  @Get('queries/export')
  @ApiOperation({ summary: 'Export Applicant Queries as CSV' })
  @RequirePermission('admission_crm.crm_query.export')
  async exportQueries(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.exportQueries(query, user);
  }

  @Get('queries')
  @ApiOperation({ summary: 'List Applicant Queries in Query Manager' })
  @RequirePermission('admission_crm.crm_query.view')
  async listQueries(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.engagementService.listQueries(query, user);
  }

  @Post('queries')
  @ApiOperation({ summary: 'Create Applicant Query' })
  @RequirePermission('admission_crm.crm_query.create')
  async createQuery(@Body() dto: CreateCrmQueryDto, @CurrentUser() user?: any) {
    return this.engagementService.createQuery(dto, user);
  }

  @Post('queries/:id/answer')
  @ApiOperation({ summary: 'Answer or close Applicant Query' })
  @RequirePermission('admission_crm.crm_query.update')
  async answerQuery(@Param('id') id: string, @Body() dto: AnswerCrmQueryDto, @CurrentUser() user?: any) {
    return this.engagementService.answerQuery(id, dto, user);
  }

  @Put('queries/:id')
  @ApiOperation({ summary: 'Update Applicant Query' })
  @RequirePermission('admission_crm.crm_query.update')
  async updateQuery(@Param('id') id: string, @Body() dto: UpdateCrmQueryDto, @CurrentUser() user?: any) {
    return this.engagementService.updateQuery(id, dto, user);
  }

  @Delete('queries/:id')
  @ApiOperation({ summary: 'Delete Applicant Query' })
  @RequirePermission('admission_crm.crm_query.delete')
  async deleteQuery(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.engagementService.deleteQuery(id, user);
  }

  // =========================================================================
  // 8. STUDENT CRM, FEES MANAGER, REPORT BUILDER, MULTI-ROUND EVALUATION
  // =========================================================================

  @Get('student-crm')
  @ApiOperation({ summary: 'Student CRM lifecycle view linking admission enquiries to enrolled students' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async listStudentCrm(@Query() query: Record<string, any>, @CurrentUser() user?: any) {
    return this.opsService.listStudentCrm(query, user);
  }

  @Post('student-crm/:enquiryId/convert-to-student')
  @ApiOperation({ summary: 'Convert offered/approved CRM enquiry into registered student record' })
  @RequirePermission('admission_crm.admission_enquiry.update')
  async convertToStudent(
    @Param('enquiryId') enquiryId: string,
    @Body() dto: ConvertLeadToStudentDto,
    @CurrentUser() user?: any
  ) {
    return this.opsService.convertLeadToStudent(enquiryId, dto, user);
  }

  @Get('fees-manager')
  @ApiOperation({ summary: 'Fees Manager – Fees & Payment Analytics Dashboard' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async getFeesManager(@Query() query: Record<string, any>) {
    return this.opsService.getFeesManagerAnalytics(query);
  }

  @Post('challans/:id/verify')
  @ApiOperation({ summary: 'Verify challan fee invoice and book payment receipt' })
  @RequirePermission('admission_crm.admission_offer.update')
  async verifyChallan(@Param('id') id: string, @Body() dto: VerifyCrmChallanDto, @CurrentUser() user?: any) {
    return this.opsService.verifyChallan(id, dto, user);
  }

  @Get('reports')
  @ApiOperation({ summary: 'List CRM Report Builder definitions and generated runs' })
  @RequirePermission('admission_crm.report_definition.view')
  async listReportBuilder() {
    return this.opsService.listReportBuilder();
  }

  @Post('reports/definitions')
  @ApiOperation({ summary: 'Create custom CRM Report Definition' })
  @RequirePermission('admission_crm.report_definition.create')
  async createReportDefinition(@Body() dto: CreateCrmReportDefinitionDto, @CurrentUser() user?: any) {
    return this.opsService.createReportDefinition(dto, user);
  }

  @Put('reports/definitions/:id')
  @ApiOperation({ summary: 'Update CRM Report Definition' })
  @RequirePermission('admission_crm.report_definition.update')
  async updateReportDefinition(@Param('id') id: string, @Body() dto: UpdateCrmReportDefinitionDto) {
    return this.opsService.updateReportDefinition(id, dto);
  }

  @Delete('reports/definitions/:id')
  @ApiOperation({ summary: 'Delete CRM Report Definition' })
  @RequirePermission('admission_crm.report_definition.delete')
  async deleteReportDefinition(@Param('id') id: string) {
    return this.opsService.deleteReportDefinition(id);
  }

  @Post('reports/definitions/:id/run')
  @ApiOperation({ summary: 'Generate a Report Run snapshot from a CRM Report Definition' })
  @RequirePermission('admission_crm.report_definition.view')
  async runReportDefinition(@Param('id') id: string, @Body() dto: RunCrmReportDto, @CurrentUser() user?: any) {
    return this.opsService.runReportDefinition(id, dto, user);
  }

  @Get('evaluations')
  @ApiOperation({ summary: 'Multi-Round Applicant Evaluation rounds and applicant scores' })
  @RequirePermission('admission_crm.crm_evaluation_round.view')
  async listEvaluations(@Query('program_id') programId?: string) {
    return this.opsService.listEvaluationOverview(programId);
  }

  @Post('evaluations/rounds')
  @ApiOperation({ summary: 'Create Multi-Round Applicant Evaluation round' })
  @RequirePermission('admission_crm.crm_evaluation_round.create')
  async createEvaluationRound(@Body() dto: CreateCrmEvaluationRoundDto) {
    return this.opsService.createEvaluationRound(dto);
  }

  @Put('evaluations/rounds/:id')
  @ApiOperation({ summary: 'Update Evaluation round' })
  @RequirePermission('admission_crm.crm_evaluation_round.update')
  async updateEvaluationRound(@Param('id') id: string, @Body() dto: UpdateCrmEvaluationRoundDto) {
    return this.opsService.updateEvaluationRound(id, dto);
  }

  @Delete('evaluations/rounds/:id')
  @ApiOperation({ summary: 'Delete Evaluation round' })
  @RequirePermission('admission_crm.crm_evaluation_round.delete')
  async deleteEvaluationRound(@Param('id') id: string) {
    return this.opsService.deleteEvaluationRound(id);
  }

  @Post('evaluations/scores')
  @ApiOperation({ summary: 'Record applicant score for an Evaluation round and roll up weighted total' })
  @RequirePermission('admission_crm.crm_evaluation_score.create')
  async upsertEvaluationScore(@Body() dto: UpsertCrmEvaluationScoreDto, @CurrentUser() user?: any) {
    return this.opsService.upsertEvaluationScore(dto, user);
  }

  // =========================================================================
  // 9. TEAM LEAD DASHBOARD, TEAMS, ASSIGNMENT RULES, SETTINGS & WHATSAPP
  // =========================================================================

  @Get('team-lead-dashboard')
  @ApiOperation({ summary: 'Team Lead Dashboard – Counsellor-Wise Lead & Activity Monitoring' })
  @RequirePermission('admission_crm.crm_team.view')
  async getTeamLeadDashboard(@Query('team_id') teamId?: string, @CurrentUser() user?: any) {
    return this.opsService.getTeamLeadDashboard(teamId, user);
  }

  @Post('teams')
  @ApiOperation({ summary: 'Create CRM Counselling Team' })
  @RequirePermission('admission_crm.crm_team.create')
  async createTeam(@Body() dto: CreateCrmTeamDto) {
    return this.opsService.createTeam(dto);
  }

  @Put('teams/:id')
  @ApiOperation({ summary: 'Update CRM Counselling Team' })
  @RequirePermission('admission_crm.crm_team.update')
  async updateTeam(@Param('id') id: string, @Body() dto: UpdateCrmTeamDto) {
    return this.opsService.updateTeam(id, dto);
  }

  @Delete('teams/:id')
  @ApiOperation({ summary: 'Delete CRM Counselling Team' })
  @RequirePermission('admission_crm.crm_team.delete')
  async deleteTeam(@Param('id') id: string) {
    return this.opsService.deleteTeam(id);
  }

  @Post('team-members')
  @ApiOperation({ summary: 'Add counsellor to CRM Team' })
  @RequirePermission('admission_crm.crm_team_member.create')
  async addTeamMember(@Body() dto: AddCrmTeamMemberDto) {
    return this.opsService.addTeamMember(dto);
  }

  @Delete('team-members/:teamId/:userId')
  @ApiOperation({ summary: 'Remove counsellor from CRM Team' })
  @RequirePermission('admission_crm.crm_team_member.delete')
  async removeTeamMember(@Param('teamId') teamId: string, @Param('userId') userId: string) {
    return this.opsService.removeTeamMember(teamId, userId);
  }

  @Get('assignment-rules')
  @ApiOperation({ summary: 'List Priority & Default Lead Assignment Rules' })
  @RequirePermission('admission_crm.crm_assignment_rule.view')
  async listAssignmentRules() {
    return this.opsService.listAssignmentRules();
  }

  @Post('assignment-rules')
  @ApiOperation({ summary: 'Create Lead Assignment Rule supporting multiple sources & programmes' })
  @RequirePermission('admission_crm.crm_assignment_rule.create')
  async createAssignmentRule(@Body() dto: CreateCrmAssignmentRuleDto) {
    return this.opsService.createAssignmentRule(dto);
  }

  @Put('assignment-rules/:id')
  @ApiOperation({ summary: 'Update Lead Assignment Rule or designate Default Rule' })
  @RequirePermission('admission_crm.crm_assignment_rule.update')
  async updateAssignmentRule(@Param('id') id: string, @Body() dto: UpdateCrmAssignmentRuleDto) {
    return this.opsService.updateAssignmentRule(id, dto);
  }

  @Delete('assignment-rules/:id')
  @ApiOperation({ summary: 'Delete Lead Assignment Rule' })
  @RequirePermission('admission_crm.crm_assignment_rule.delete')
  async deleteAssignmentRule(@Param('id') id: string) {
    return this.opsService.deleteAssignmentRule(id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get CRM Settings: Web Widgets, Assignment Rules, Funnel Stages, RBAC & Multi-Program toggles' })
  @RequirePermission('admission_crm.settings.configure')
  async getSettings(@Req() req: Request) {
    return this.opsService.getSettingsOverview(this.getHost(req));
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update CRM Module Settings (country code, multi-program application, Meta webhook, IVR)' })
  @RequirePermission('admission_crm.settings.configure')
  async updateSettings(@Body() dto: UpdateCrmModuleSettingsDto, @CurrentUser() user?: any) {
    return this.opsService.updateModuleSettings(dto, user);
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Create or update Lead Source or Conversion Funnel Stage in lookup_value' })
  @RequirePermission('admission_crm.settings.configure')
  async upsertLookup(@Body() dto: UpsertCrmLookupValueDto) {
    return this.opsService.upsertCrmLookupValue(dto);
  }

  @Delete('settings/lookups/:id')
  @ApiOperation({ summary: 'Delete Lead Source or Conversion Funnel Stage' })
  @RequirePermission('admission_crm.settings.configure')
  async deleteLookup(@Param('id') id: string) {
    return this.opsService.deleteCrmLookupValue(id);
  }

  @Post('settings/widgets')
  @ApiOperation({ summary: 'Create Website Integration (CRM Web Widget)' })
  @RequirePermission('admission_crm.settings.configure')
  async createWidget(@Body() dto: CreateCrmWebsiteWidgetDto, @Req() req: Request) {
    return this.opsService.createWebsiteWidget(dto, this.getHost(req));
  }

  @Put('settings/widgets/:id')
  @ApiOperation({ summary: 'Update Website Integration (CRM Web Widget)' })
  @RequirePermission('admission_crm.settings.configure')
  async updateWidget(@Param('id') id: string, @Body() dto: UpdateCrmWebsiteWidgetDto) {
    return this.opsService.updateWebsiteWidget(id, dto);
  }

  @Delete('settings/widgets/:id')
  @ApiOperation({ summary: 'Delete Website Integration (CRM Web Widget)' })
  @RequirePermission('admission_crm.settings.configure')
  async deleteWidget(@Param('id') id: string) {
    return this.opsService.deleteWebsiteWidget(id);
  }

  @Post('settings/rbac-grants')
  @ApiOperation({ summary: 'Configure Role-Based Access Control screen grant for Admission CRM' })
  @RequirePermission('admission_crm.settings.configure')
  async upsertRbacGrant(@Body() dto: UpsertCrmRbacGrantDto, @CurrentUser() user?: any) {
    return this.opsService.upsertRbacGrant(dto, user);
  }

  @Delete('settings/rbac-grants/:id')
  @ApiOperation({ summary: 'Revoke Admission CRM RBAC grant' })
  @RequirePermission('admission_crm.settings.configure')
  async deleteRbacGrant(@Param('id') id: string) {
    return this.opsService.deleteRbacGrant(id);
  }

  @Get('settings/whatsapp')
  @ApiOperation({ summary: 'Settings - WhatsApp Integration & Analytics' })
  @RequirePermission('admission_crm.settings.configure')
  async getWhatsAppIntegration() {
    return this.opsService.getWhatsAppIntegration();
  }

  @Put('settings/whatsapp')
  @ApiOperation({ summary: 'Update WhatsApp Integration preferences' })
  @RequirePermission('admission_crm.settings.configure')
  async updateWhatsAppSettings(@Body() dto: UpdateCrmWhatsAppSettingsDto, @CurrentUser() user?: any) {
    return this.opsService.updateWhatsAppSettings(dto, user);
  }

  @Post('settings/whatsapp/templates')
  @ApiOperation({ summary: 'Create or update WhatsApp Business message template' })
  @RequirePermission('admission_crm.settings.configure')
  async upsertWhatsAppTemplate(@Body() dto: UpsertCrmWhatsAppTemplateDto) {
    return this.opsService.upsertWhatsAppTemplate(dto);
  }

  @Public()
  @Get('public/widgets/:token')
  @ApiOperation({ summary: 'Public CRM Web Widget configuration & active programmes' })
  async getPublicWidget(@Param('token') token: string) {
    return this.opsService.getPublicWidgetByToken(token);
  }

  @Public()
  @Post('public/widgets/:token/submit')
  @ApiOperation({ summary: 'Public CRM Web Widget lead capture submission' })
  async submitPublicWidget(@Param('token') token: string, @Body() dto: SubmitCrmWidgetLeadDto) {
    return this.opsService.submitPublicWidgetLead(token, dto);
  }

  // =========================================================================
  // 10. EDITABLE DOCUMENT TEMPLATES & WORKER PDF PRINT
  // =========================================================================

  @Get('print-templates')
  @ApiOperation({ summary: 'List editable Admission CRM document templates (Offer Letter & Registers)' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async listPrintTemplates() {
    return this.opsService.listPrintTemplates();
  }

  @Put('print-templates/:id')
  @ApiOperation({ summary: 'Edit Admission CRM print document template layout and HTML' })
  @RequirePermission('admission_crm.settings.configure')
  async updatePrintTemplate(@Param('id') id: string, @Body() dto: UpdateCrmPrintTemplateDto) {
    return this.opsService.updatePrintTemplate(id, dto);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Admission Offer Letter, Lead Register or Consultancy Statement to PDF' })
  @RequirePermission('admission_crm.admission_enquiry.view')
  async renderPdfPrint(@Body() dto: PrintCrmDocumentDto, @CurrentUser() user?: any) {
    return this.opsService.renderPdfPrintJob(dto, user);
  }
}
