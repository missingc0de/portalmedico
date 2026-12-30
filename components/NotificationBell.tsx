import React from 'react';
import { User } from '../types';

export interface AppNotification {
  id: string;
  recipientUsername: string;
  type: 'new_post' | 'like' | 'comment' | 'mention';
  actorUsername: string;
  actorName: string;
  postId: string;
  postPreview: string;
  commentPreview?: string;
  createdAt: any;
  read: boolean;
}

// Notifications & mentions disabled to conserve Firebase quota
export const createNewPostNotifications = async (
  _actorUsername: string,
  _actorName: string,
  _postId: string,
  _postContent: string,
) => {};

export const createLikeNotification = async (
  _actorUsername: string,
  _actorName: string,
  _authorUsername: string,
  _postId: string,
  _postContent: string,
) => {};

export const createCommentNotification = async (
  _actorUsername: string,
  _actorName: string,
  _authorUsername: string,
  _postId: string,
  _postContent: string,
  _commentText: string,
) => {};

export const createMentionNotifications = async (
  _content: string,
  _actorUsername: string,
  _actorName: string,
  _postId: string,
) => {};

interface NotificationBellProps {
  loggedInUser: User;
  onNavigateToSocial?: () => void;
}

const NotificationBell: React.FC<NotificationBellProps> = () => null;

export default NotificationBell;
