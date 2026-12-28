import React from "react";
import { PulseComposerSheet } from "@/src/components/pulse/PulseComposerSheet";
import { PulseShareSheet } from "@/src/components/pulse/PulseShareSheet";
import { PulseSheets } from "@/src/components/pulse/PulseSheets";
import { StoryCreatorSheet, StoryViewerSheet } from "@/src/components/pulse/StoryCreatorSheet";
import type { usePulseState } from "@/src/components/pulse/usePulseState";

interface PulseModalsProps {
  readonly state: ReturnType<typeof usePulseState>;
  readonly currentUserId: string | null;
  readonly onOpenProfile: (userId: string) => void;
  readonly onOpenInbox: () => void;
}

export function PulseModals({
  state,
  currentUserId,
  onOpenProfile,
  onOpenInbox,
}: PulseModalsProps) {
  return (
    <>
      <PulseComposerSheet
        visible={state.showComposer}
        onClose={() => state.setShowComposer(false)}
        sheetError={state.sheetError}
        postType={state.postType}
        onSelectPostType={state.setPostType}
        cardMetric={state.cardMetric}
        onChangeCardMetric={state.setCardMetric}
        caption={state.caption}
        onChangeCaption={state.setCaption}
        visibility={state.visibility}
        onSelectVisibility={state.setVisibility}
        macrosVisible={state.macrosVisible}
        onChangeMacrosVisible={state.setMacrosVisible}
        blurPreview={state.blurPreview}
        onChangeBlurPreview={state.setBlurPreview}
        attachedMedia={state.attachedMedia}
        uploadingMedia={state.uploadingMedia}
        onAttachMedia={(kind) => void state.attachSnapshotMedia(kind)}
        onRemoveMedia={() => state.setAttachedMedia(null)}
        publishing={state.publishing}
        onPublish={() => void state.publishPost()}
      />

      <PulseSheets
        currentUserId={currentUserId}
        sheetError={state.sheetError}
        showDiscover={state.showDiscover}
        onCloseDiscover={() => state.setShowDiscover(false)}
        discoverQ={state.discoverQ}
        onChangeDiscoverQ={state.setDiscoverQ}
        onSearchPeople={(q) => void state.searchPeople(q)}
        athletes={state.athletes}
        onPressAthlete={(uid) => {
          state.setShowDiscover(false);
          onOpenProfile(uid);
        }}
        onToggleFollow={(athlete) => void state.toggleFollow(athlete)}
        commentPost={state.commentPost}
        onCloseComments={() => state.setCommentPost(null)}
        comments={state.comments}
        newComment={state.newComment}
        onChangeNewComment={state.setNewComment}
        onSendComment={() => void state.sendComment()}
        onDeleteComment={(postId, cid) => void state.deleteOwnComment(postId, cid)}
        onReportComment={(cid) => void state.reportContentItem("comment", cid)}
      />

      <StoryCreatorSheet
        visible={state.showStoryCreator}
        onClose={() => state.setShowStoryCreator(false)}
        sheetError={state.sheetError}
        busy={state.creatingStory}
        onPublish={(payload) => void state.publishStory(payload)}
      />

      <StoryViewerSheet
        story={state.activeStory}
        currentUserId={currentUserId}
        viewCount={state.storyViewCount}
        viewers={state.storyViewers}
        onClose={() => state.setActiveStory(null)}
        onReport={(storyId) => void state.reportContentItem("story", storyId)}
      />

      <PulseShareSheet
        post={state.sharePost}
        conversations={state.shareConversations}
        sharingConvId={state.sharingConvId}
        sheetError={state.sheetError}
        onClose={() => state.setSharePost(null)}
        onSendToConversation={(cid) => void state.sendPostToConversation(cid)}
        onOpenInbox={onOpenInbox}
      />
    </>
  );
}
