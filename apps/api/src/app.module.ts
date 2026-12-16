import { Module, MiddlewareConsumer, NestModule, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { NavigationModule } from './navigation/navigation.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { SharedServicesModule } from './shared-services/shared.module.js';
import { InstituteSettingsModule } from './institute-settings/institute-settings.module.js';
import { AccessManagementModule } from './access-management/access-management.module.js';
import { WorkspaceModule } from './workspace/workspace.module.js';
import { PersonaliseModule } from './personalise/personalise.module.js';
import { EmployeeRegistrationModule } from './employee-registration/employee-registration.module.js';
import { StudentDetailsModule } from './student-details/student-details.module.js';
import { NoticeBoardModule } from './notice-board/notice-board.module.js';
import { HelpDeskModule } from './help-desk/help-desk.module.js';
import { SmsPanelModule } from './sms-panel/sms-panel.module.js';
import { AdmissionsModule } from './admissions/admissions.module.js';
import { FormsModule } from './forms/forms.module.js';
import { AdmissionCrmModule } from './admission-crm/admission-crm.module.js';
import { FeesModule } from './fees/fees.module.js';
import { AccountingModule } from './accounting/accounting.module.js';
import { WebsiteIntegrationModule } from './website-integration/website-integration.module.js';
import { CourseManagementModule } from './course-management/course-management.module.js';
import { SyllabusModule } from './syllabus/syllabus.module.js';
import { TimetableModule } from './timetable/timetable.module.js';
import { AcademicPlanningModule } from './academic-planning/academic-planning.module.js';
import { OutcomesModule } from './outcomes/outcomes.module.js';
import { QuestionBankModule } from './question-bank/question-bank.module.js';
import { OnlineExamModule } from './online-exam/online-exam.module.js';
import { AssignmentsModule } from './assignments/assignments.module.js';
import { ResultAnalysisModule } from './result-analysis/result-analysis.module.js';
import { RubricsModule } from './rubrics/rubrics.module.js';
import { CourseFileModule } from './course-file/course-file.module.js';
import { LmsModule } from './lms/lms.module.js';
import { OnlineCoursesModule } from './online-courses/online-courses.module.js';
import { PeerLearningModule } from './peer-learning/peer-learning.module.js';
import { MentoringModule } from './mentoring/mentoring.module.js';
import { AutonomousExamModule } from './autonomous-exam/autonomous-exam.module.js';

import { TenantResolutionMiddleware } from './common/middleware/tenant-resolution.middleware.js';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter.js';
import { TenantGuard } from './common/guards/tenant.guard.js';
import { AuthGuard } from './common/guards/auth.guard.js';
import { ModuleEnabledGuard } from './common/guards/module-enabled.guard.js';
import { PermissionGuard } from './common/guards/permission.guard.js';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    NavigationModule,
    PlatformModule,
    SharedServicesModule,
    InstituteSettingsModule,
    AccessManagementModule,
    WorkspaceModule,
    PersonaliseModule,
    EmployeeRegistrationModule,
    StudentDetailsModule,
    NoticeBoardModule,
    HelpDeskModule,
    SmsPanelModule,
    AdmissionsModule,
    FormsModule,
    AdmissionCrmModule,
    FeesModule,
    AccountingModule,
    WebsiteIntegrationModule,
    CourseManagementModule,
    SyllabusModule,
    TimetableModule,
    AcademicPlanningModule,
    OutcomesModule,
    QuestionBankModule,
    OnlineExamModule,
    AssignmentsModule,
    ResultAnalysisModule,
    RubricsModule,
    CourseFileModule,
    LmsModule,
    OnlineCoursesModule,
    PeerLearningModule,
    MentoringModule,
    AutonomousExamModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: TenantGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ModuleEnabledGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(TenantResolutionMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
