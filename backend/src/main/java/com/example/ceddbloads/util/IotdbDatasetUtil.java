package com.example.ceddbloads.util;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class IotdbDatasetUtil {
    private static Method method(Object obj, String name, Class<?>... types) throws Exception {
        Method m = obj.getClass().getMethod(name, types);
        m.setAccessible(true);
        return m;
    }

    public static List<String> getColumnNames(Object ds) throws Exception {
        try {
            @SuppressWarnings("unchecked")
            List<String> cols = (List<String>) method(ds, "getColumnNames").invoke(ds);
            return cols == null ? Collections.emptyList() : cols;
        } catch (NoSuchMethodException ignore) {
            return Collections.emptyList();
        }
    }

    public static List<String> getColumnTypes(Object ds) throws Exception {
        try {
            @SuppressWarnings("unchecked")
            List<Object> types = (List<Object>) method(ds, "getColumnTypes").invoke(ds);
            List<String> out = new ArrayList<>();
            for (Object t : types) out.add(String.valueOf(t));
            return out;
        } catch (NoSuchMethodException ignore) {
            return Collections.emptyList();
        }
    }

    public static boolean hasNext(Object ds) throws Exception {
        return (boolean) method(ds, "hasNext").invoke(ds);
    }

    public static Object next(Object ds) throws Exception {
        return method(ds, "next").invoke(ds);
    }

    public static long getTimestamp(Object rowRecord) throws Exception {
        return (long) method(rowRecord, "getTimestamp").invoke(rowRecord);
    }

    public static List<?> getFields(Object rowRecord) throws Exception {
        @SuppressWarnings("unchecked")
        List<Object> f = (List<Object>) method(rowRecord, "getFields").invoke(rowRecord);
        return f;
    }

    public static String fieldStringValue(Object field) throws Exception {
        Object v = method(field, "getStringValue").invoke(field);
        return v == null ? null : v.toString();
    }

    public static void closeQuietly(Object ds) {
        try {
            if (ds instanceof AutoCloseable) {
                ((AutoCloseable) ds).close();
            } else {
                Method m = ds.getClass().getMethod("close");
                m.invoke(ds);
            }
        } catch (Throwable ignore) {
        }
    }
}

