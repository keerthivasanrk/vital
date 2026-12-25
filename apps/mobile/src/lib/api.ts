import { createAuthHealthMethods } from "@/src/lib/api/authHealth";
import { createFitnessNutritionMethods } from "@/src/lib/api/fitnessNutrition";
import {
  type AuthLifecycleHandlers,
  VitalHttpTransport,
} from "@/src/lib/api/httpClient";
import { createSocialPlatformMethods } from "@/src/lib/api/socialPlatform";

export * from "@/src/lib/api/errors";
export * from "@/src/lib/api/types";

export class VitalClient {
  private readonly transport = new VitalHttpTransport();

  private readonly authHealth = createAuthHealthMethods(this.transport);
  private readonly fitnessNutrition = createFitnessNutritionMethods(this.transport);
  private readonly socialPlatform = createSocialPlatformMethods(this.transport);

  getBaseUrl = () => this.transport.getBaseUrl();
  setBaseUrl = (url: string) => this.transport.setBaseUrl(url);
  setToken = (token: string | null) => this.transport.setToken(token);
  setRefreshToken = (token: string | null) => this.transport.setRefreshToken(token);
  setAuthHandlers = (handlers: AuthLifecycleHandlers) => this.transport.setAuthHandlers(handlers);
  request = <T>(path: string, init?: RequestInit) => this.transport.request<T>(path, init);

  register = this.authHealth.register;
  login = this.authHealth.login;
  refreshToken = this.authHealth.refreshToken;
  logout = this.authHealth.logout;
  getMe = this.authHealth.getMe;
  updateProfile = this.authHealth.updateProfile;
  submitOnboardingStage = this.authHealth.submitOnboardingStage;
  getConsents = this.authHealth.getConsents;
  updateConsents = this.authHealth.updateConsents;
  updateConsent = this.authHealth.updateConsent;
  getAccountCentre = this.authHealth.getAccountCentre;
  updateSettings = this.authHealth.updateSettings;
  changePassword = this.authHealth.changePassword;
  logoutAllSessions = this.authHealth.logoutAllSessions;
  createGoal = this.authHealth.createGoal;
  recordMeasurement = this.authHealth.recordMeasurement;
  getHealthOverview = this.authHealth.getHealthOverview;
  customizeTargets = this.authHealth.customizeTargets;
  resetTargets = this.authHealth.resetTargets;
  getScientificReferences = this.authHealth.getScientificReferences;
  getSampleDay = this.authHealth.getSampleDay;
  getScreening = this.authHealth.getScreening;
  submitScreening = this.authHealth.submitScreening;
  getAuraPlan = this.authHealth.getAuraPlan;
  claimFirstWin = this.authHealth.claimFirstWin;

  getDailySchedule = this.fitnessNutrition.getDailySchedule;
  completePlannerItem = this.fitnessNutrition.completePlannerItem;
  skipPlannerItem = this.fitnessNutrition.skipPlannerItem;
  rescheduleItem = this.fitnessNutrition.rescheduleItem;
  getExercises = this.fitnessNutrition.getExercises;
  previewWorkoutPlan = this.fitnessNutrition.previewWorkoutPlan;
  confirmWorkoutPlan = this.fitnessNutrition.confirmWorkoutPlan;
  generateWorkout = this.fitnessNutrition.generateWorkout;
  getTodayWorkout = this.fitnessNutrition.getTodayWorkout;
  updateWorkoutSession = this.fitnessNutrition.updateWorkoutSession;
  getPersonalRecords = this.fitnessNutrition.getPersonalRecords;
  searchFoods = this.fitnessNutrition.searchFoods;
  getOfflineCatalog = this.fitnessNutrition.getOfflineCatalog;
  getFoodDetail = this.fitnessNutrition.getFoodDetail;
  getUtensils = this.fitnessNutrition.getUtensils;
  updateUtensils = this.fitnessNutrition.updateUtensils;
  getMealDetail = this.fitnessNutrition.getMealDetail;
  updateMeal = this.fitnessNutrition.updateMeal;
  deleteMeal = this.fitnessNutrition.deleteMeal;
  copyYesterdayMeals = this.fitnessNutrition.copyYesterdayMeals;
  saveMealAsRecipe = this.fitnessNutrition.saveMealAsRecipe;
  parseVoiceMeal = this.fitnessNutrition.parseVoiceMeal;
  lookupBarcode = this.fitnessNutrition.lookupBarcode;
  parseLabelOcr = this.fitnessNutrition.parseLabelOcr;
  createCustomFood = this.fitnessNutrition.createCustomFood;
  reportFoodError = this.fitnessNutrition.reportFoodError;
  getNextMeal = this.fitnessNutrition.getNextMeal;
  getMealPlan = this.fitnessNutrition.getMealPlan;
  generateMealPlan = this.fitnessNutrition.generateMealPlan;
  swapMealPlanItem = this.fitnessNutrition.swapMealPlanItem;
  getCleanPlate = this.fitnessNutrition.getCleanPlate;
  logCleanPlate = this.fitnessNutrition.logCleanPlate;
  getSupplementFasting = this.fitnessNutrition.getSupplementFasting;
  logSupplementFasting = this.fitnessNutrition.logSupplementFasting;
  recognizeFood = this.fitnessNutrition.recognizeFood;
  logMeal = this.fitnessNutrition.logMeal;
  getNutritionSummary = this.fitnessNutrition.getNutritionSummary;
  getNutritionHistory = this.fitnessNutrition.getNutritionHistory;
  getRecipes = this.fitnessNutrition.getRecipes;
  createRecipe = this.fitnessNutrition.createRecipe;
  getMealRecommendations = this.fitnessNutrition.getMealRecommendations;
  getHydrationToday = this.fitnessNutrition.getHydrationToday;
  logHydration = this.fitnessNutrition.logHydration;
  startCaptureSession = this.fitnessNutrition.startCaptureSession;
  submitLiveEvidence = this.fitnessNutrition.submitLiveEvidence;

  getGamificationProfile = this.socialPlatform.getGamificationProfile;
  awardActivity = this.socialPlatform.awardActivity;
  getChallenges = this.socialPlatform.getChallenges;
  createChallenge = this.socialPlatform.createChallenge;
  joinChallenge = this.socialPlatform.joinChallenge;
  getLeaderboard = this.socialPlatform.getLeaderboard;
  getAchievements = this.socialPlatform.getAchievements;
  getFeed = this.socialPlatform.getFeed;
  getStories = this.socialPlatform.getStories;
  createStory = this.socialPlatform.createStory;
  createPost = this.socialPlatform.createPost;
  reactToPost = this.socialPlatform.reactToPost;
  toggleSavePost = this.socialPlatform.toggleSavePost;
  getPostComments = this.socialPlatform.getPostComments;
  addPostComment = this.socialPlatform.addPostComment;
  reportContent = this.socialPlatform.reportContent;
  discoverUsers = this.socialPlatform.discoverUsers;
  getSocialProfile = this.socialPlatform.getSocialProfile;
  getChasers = this.socialPlatform.getChasers;
  getChasing = this.socialPlatform.getChasing;
  followUser = this.socialPlatform.followUser;
  unfollowUser = this.socialPlatform.unfollowUser;
  blockUser = this.socialPlatform.blockUser;
  getCommunities = this.socialPlatform.getCommunities;
  joinCommunity = this.socialPlatform.joinCommunity;
  getConversations = this.socialPlatform.getConversations;
  startConversation = this.socialPlatform.startConversation;
  getMessages = this.socialPlatform.getMessages;
  sendMessage = this.socialPlatform.sendMessage;
  askCoach = this.socialPlatform.askCoach;
  executeCoachAction = this.socialPlatform.executeCoachAction;
  getCoachMemories = this.socialPlatform.getCoachMemories;
  deleteCoachMemory = this.socialPlatform.deleteCoachMemory;
  getNotifications = this.socialPlatform.getNotifications;
  getSubscription = this.socialPlatform.getSubscription;
  getPlans = this.socialPlatform.getPlans;
  getFeatureFlags = this.socialPlatform.getFeatureFlags;
  exportMyData = this.socialPlatform.exportMyData;
  deleteMyAccount = this.socialPlatform.deleteMyAccount;
}

export const vitalClient = new VitalClient();
