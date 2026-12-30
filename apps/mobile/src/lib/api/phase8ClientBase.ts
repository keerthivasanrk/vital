import {
  type AuthLifecycleHandlers,
  VitalHttpTransport,
} from "@/src/lib/api/httpClient";
import { createSocialPlatformMethods } from "@/src/lib/api/socialPlatform";

export class VitalPhase8ClientBase {
  protected readonly transport = new VitalHttpTransport();
  protected readonly socialPlatform = createSocialPlatformMethods(this.transport);

  getBaseUrl = () => this.transport.getBaseUrl();
  setBaseUrl = (url: string) => this.transport.setBaseUrl(url);
  setToken = (token: string | null) => this.transport.setToken(token);
  getToken = () => this.transport.getToken();
  setRefreshToken = (token: string | null) => this.transport.setRefreshToken(token);
  setAuthHandlers = (handlers: AuthLifecycleHandlers) => this.transport.setAuthHandlers(handlers);
  request = <T>(path: string, init?: RequestInit) => this.transport.request<T>(path, init);

  getSubscription = this.socialPlatform.getSubscription;
  getPlans = this.socialPlatform.getPlans;
  getEntitlements = this.socialPlatform.getEntitlements;
  checkoutSubscription = this.socialPlatform.checkoutSubscription;
  confirmSubscriptionCheckout = this.socialPlatform.confirmSubscriptionCheckout;
  cancelSubscription = this.socialPlatform.cancelSubscription;
  restoreSubscription = this.socialPlatform.restoreSubscription;

  listCoaches = this.socialPlatform.listCoaches;
  getCoachDetail = this.socialPlatform.getCoachDetail;
  listOffers = this.socialPlatform.listOffers;
  seedMarketplaceDemo = this.socialPlatform.seedMarketplaceDemo;
  enrollInOffer = this.socialPlatform.enrollInOffer;
  listMyEnrollments = this.socialPlatform.listMyEnrollments;
  updateEnrollmentConsent = this.socialPlatform.updateEnrollmentConsent;
  revokeConsentGrant = this.socialPlatform.revokeConsentGrant;
  submitCoachReview = this.socialPlatform.submitCoachReview;

  getMyCoachApplication = this.socialPlatform.getMyCoachApplication;
  applyAsCoach = this.socialPlatform.applyAsCoach;
  uploadCoachCredential = this.socialPlatform.uploadCoachCredential;
  createCoachOffer = this.socialPlatform.createCoachOffer;
  listCoachHubClients = this.socialPlatform.listCoachHubClients;
  getCoachClientSummary = this.socialPlatform.getCoachClientSummary;
  generateVitaCoachAssistDraft = this.socialPlatform.generateVitaCoachAssistDraft;
  pushCoachProgram = this.socialPlatform.pushCoachProgram;
  recordCoachMessageMeta = this.socialPlatform.recordCoachMessageMeta;
  getCoachEarnings = this.socialPlatform.getCoachEarnings;
}
