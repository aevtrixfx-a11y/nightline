
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    function hasAccess() {
      return request.auth != null;
    }

    match /users/{uid} {
      allow read: if hasAccess();

      allow create, update: if hasAccess()
        && request.auth.uid == uid
        && request.resource.data.displayName is string
        && request.resource.data.displayName.size() >= 2
        && request.resource.data.displayName.size() <= 24;

      allow delete: if hasAccess()
        && request.auth.uid == uid;
    }

    match /groupMessages/{messageId} {
      allow read: if hasAccess();

      allow create: if hasAccess()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.text is string
        && request.resource.data.text.size() > 0
        && request.resource.data.text.size() <= 2000;

      allow update, delete: if false;
    }

    match /chats/{chatId} {

      function isParticipant() {
        return hasAccess()
          && request.auth.uid in resource.data.participants;
      }

      allow read: if isParticipant();

      allow create: if hasAccess()
        && request.auth.uid in request.resource.data.participants
        && request.resource.data.participants.size() == 2;

      allow update: if isParticipant()
        && request.resource.data.participants == resource.data.participants;

      allow delete: if isParticipant();

      match /messages/{messageId} {

        function parentChat() {
          return get(
            /databases/$(database)/documents/chats/$(chatId)
          ).data;
        }

        allow read: if hasAccess()
          && request.auth.uid in parentChat().participants;

        allow create: if hasAccess()
          && request.auth.uid in parentChat().participants
          && request.resource.data.uid == request.auth.uid
          && request.resource.data.text is string
          && request.resource.data.text.size() > 0
          && request.resource.data.text.size() <= 2000;

        allow delete: if hasAccess()
          && request.auth.uid in parentChat().participants;

        allow update: if false;
      }
    }
  }
}
