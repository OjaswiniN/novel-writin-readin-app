package taleo.apiroot.api;

/**
 * Provider port. A deployment adapter must implement secure credentials, explicit network deadlines,
 * supported-language validation and data-processing controls. No external provider is configured here.
 */
public interface TranslationProvider {
    record Result(String title,String body) {}
    Result translate(String sourceLanguage,String targetLanguage,String title,String body) throws Exception;
}
