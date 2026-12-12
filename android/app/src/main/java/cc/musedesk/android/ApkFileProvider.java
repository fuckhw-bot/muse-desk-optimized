package cc.musedesk.android;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Minimal dependency-free FileProvider equivalent. It serves .apk files
 * from cache/updates (in-app update install) and .jpg files from
 * cache/camera (chat camera capture for WebView upload), so no AndroidX
 * Core dependency is needed for the manual build.
 */
public class ApkFileProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    private File resolve(Uri uri) throws FileNotFoundException {
        if (getContext() == null) throw new FileNotFoundException("no context");
        String name = uri.getLastPathSegment();
        java.util.List<String> seg = uri.getPathSegments();
        String area = seg != null && !seg.isEmpty() ? seg.get(0) : "";
        boolean apk = "updates".equals(area) && name != null && name.endsWith(".apk");
        boolean jpg = "camera".equals(area) && name != null && name.endsWith(".jpg");
        boolean png = "screenshots".equals(area) && name != null && name.endsWith(".png");
        if ((!apk && !jpg && !png) || name.contains("/") || name.contains("..")) {
            throw new FileNotFoundException("invalid file name");
        }
        File dir = new File(getContext().getCacheDir(), area);
        File file = new File(dir, name);
        try {
            String canonicalDir = dir.getCanonicalPath();
            String canonicalFile = file.getCanonicalPath();
            if (!canonicalFile.startsWith(canonicalDir + File.separator)) {
                throw new FileNotFoundException("outside updates dir");
            }
        } catch (java.io.IOException e) {
            throw new FileNotFoundException(e.getMessage());
        }
        if (!file.isFile()) throw new FileNotFoundException(name);
        return file;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        // Write access is camera-capture only: a granted read URI for
        // an update APK / screenshot must never become a write handle
        // that could swap the file between verify and install.
        boolean write = mode != null && mode.contains("w");
        if (write) {
            String name = uri.getLastPathSegment();
            java.util.List<String> seg = uri.getPathSegments();
            String area = seg != null && !seg.isEmpty() ? seg.get(0) : "";
            if (!"camera".equals(area) || name == null
                    || !name.endsWith(".jpg")) {
                throw new FileNotFoundException("read-only area");
            }
        }
        File file = write ? resolveForWrite(uri) : resolve(uri);
        int m = mode != null && mode.contains("w")
                ? ParcelFileDescriptor.MODE_WRITE_ONLY
                        | ParcelFileDescriptor.MODE_CREATE
                        | ParcelFileDescriptor.MODE_TRUNCATE
                : ParcelFileDescriptor.MODE_READ_ONLY;
        return ParcelFileDescriptor.open(file, m);
    }

    private File resolveForWrite(Uri uri) throws FileNotFoundException {
        try {
            return resolve(uri);
        } catch (FileNotFoundException e) {
            // Camera target may not exist yet; validate path then create.
            if (getContext() == null) throw e;
            String name = uri.getLastPathSegment();
            java.util.List<String> seg = uri.getPathSegments();
            String area = seg != null && !seg.isEmpty() ? seg.get(0) : "";
            if (!"camera".equals(area) || name == null || !name.endsWith(".jpg")
                    || name.contains("/") || name.contains("..")) throw e;
            File dir = new File(getContext().getCacheDir(), "camera");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, name);
        }
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        try {
            File file = resolve(uri);
            MatrixCursor cursor = new MatrixCursor(
                    new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
            cursor.addRow(new Object[]{file.getName(), file.length()});
            return cursor;
        } catch (FileNotFoundException e) {
            return new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        }
    }

    @Override public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null && name.endsWith(".jpg")) return "image/jpeg";
        if (name != null && name.endsWith(".png")) return "image/png";
        return "application/vnd.android.package-archive";
    }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
