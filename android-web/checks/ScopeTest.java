package org.kavach.practice;

public final class ScopeTest {
    static void check(boolean ok) {
        if (!ok) throw new AssertionError("Unexpected mobile scope");
    }

    public static void main(String[] args) {
        String host = "https://desk.invalid:9443";
        for (String invalid : new String[]{"", "http://desk.invalid", "https://user@desk.invalid",
                "https://desk.invalid:0", host+"/admin", host+"?q=1", host+"#secret"}) {
            try { new MobileScope(invalid,false); throw new AssertionError("Invalid origin"); }
            catch (IllegalArgumentException expected) { }
        }
        MobileScope crew = new MobileScope(host,true), resident = new MobileScope(host,false);
        check(crew.page(crew.start()) && resident.page(resident.start()));
        check(!crew.page(resident.start()) && !resident.page(crew.start()));
        check(crew.page(crew.start()+"#pair=0123456789abcdef0123456789abcdef0123456789abcdef"));
        check(!crew.page(crew.start()+"?name=operator") && !crew.page(crew.start()+"#pair=short"));
        check(resident.page(host+"/quick?hazard=cyclone"));
        for (String address : new String[]{null, host+"/admin", host+"/api/command", host+"/%72esident",
                "https://desk.invalid/resident", host+"@other.invalid/resident", "file:///resident",
                "javascript:alert(1)", host+"/quick/../admin", host+"/support", "https://other.invalid/quick"}) {
            check(!crew.page(address) && !resident.page(address));
        }
        System.out.println("Practice origin and role checks passed");
    }
}
