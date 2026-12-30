package io.github.veigapunk.feirafuriosa;

import android.content.Intent;
import android.net.Uri;

import java.util.Locale;
import java.util.regex.Pattern;

/** Reads a room code from the app's own link, feirafuriosa://join?room=CODE. */
final class Invite {
    /** The format js/net.js newRoomCode() produces: six characters, no 0/O or 1/I/L. */
    private static final Pattern CODE = Pattern.compile("[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}");

    /** Returned for an invite link whose room code is missing or malformed. */
    static final String MALFORMED = "";

    private Invite() {}

    /** The room code of a VIEW intent, {@link #MALFORMED} for a broken invite, or null when it is a plain launch. */
    static String roomCode(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
        Uri uri = intent.getData();
        if (uri == null) return null;
        if (!uri.isHierarchical() || !"feirafuriosa".equals(uri.getScheme()) || !"join".equals(uri.getHost())) return MALFORMED;
        String room = uri.getQueryParameter("room");
        if (room == null) return MALFORMED;
        String code = room.trim().toUpperCase(Locale.ROOT);
        return CODE.matcher(code).matches() ? code : MALFORMED;
    }
}
