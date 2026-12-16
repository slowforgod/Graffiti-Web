package kr.ac.khu.graffiti.wish;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/** Binds {@link WishProperties} and lets an unchanged tree answer 304 (W-09, Spring's ShallowEtagHeaderFilter). */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(WishProperties.class)
class WishWebConfig {

    @Bean
    FilterRegistrationBean<ShallowEtagHeaderFilter> wishTreeEtag() {
        FilterRegistrationBean<ShallowEtagHeaderFilter> registration =
                new FilterRegistrationBean<>(new ShallowEtagHeaderFilter());
        registration.addUrlPatterns("/api/wishes");
        registration.setName("wishTreeEtag");
        return registration;
    }
}
