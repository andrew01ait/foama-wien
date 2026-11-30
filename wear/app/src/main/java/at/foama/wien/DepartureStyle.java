package at.foama.wien;

enum DepartureStyle {
    CLASSIC("classic","Klassisch"), BOARD("board","Tafel"), RINGS("rings","Ringe");

    static final String KEY = "departureStyle";
    static final String COMMUTER_KEY = "commuterDepartureStyle";
    static final String DETAIL_KEY = "detailDepartureStyle";
    final String id, label;

    DepartureStyle(String id,String label) { this.id=id;this.label=label; }

    static DepartureStyle stored(String id) {
        for (DepartureStyle style : values()) if (style.id.equals(id)) return style;
        return CLASSIC;
    }
}
