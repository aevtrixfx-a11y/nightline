const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {initializeApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");

initializeApp();
const sharedPasscode = defineSecret("CHAT_PASSCODE");

exports.verifySharedCode = onCall({secrets:[sharedPasscode]}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const submitted = String(request.data?.passcode || "");
  if (submitted !== sharedPasscode.value()) {
    throw new HttpsError("permission-denied", "That passcode is not correct.");
  }
  await getAuth().setCustomUserClaims(request.auth.uid, {chatAccess:true});
  return {ok:true};
});