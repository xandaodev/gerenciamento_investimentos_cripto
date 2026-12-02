package br.com.criptovision.dto.v1;

import io.swagger.v3.oas.annotations.media.Schema;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AssignableTypeFilter;

import java.lang.reflect.Field;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Todo valor financeiro do /api/v1 trafega como texto (decisões A e AI). Este teste
 * percorre os records de {@code dto/v1} e falha se algum campo {@link BigDecimal}
 * estiver sem {@link DecimalTexto} (que faz o JSON) ou sem
 * {@code @Schema(type = "string", format = "decimal")} (que faz o OpenAPI e, dele, o
 * cliente TypeScript): sem os dois, um valor voltaria a ser número no JavaScript.
 */
class DecimaisComoTextoV1Test {

    @Test
    void todoBigDecimalDosDtosV1DeveSerTextoNoJsonENoOpenApi() throws Exception {
        List<Class<?>> records = recordsDoPacote();
        assertThat(records).as("records encontrados em dto/v1").isNotEmpty();

        List<String> problemas = new ArrayList<>();
        int decimais = 0;

        for (Class<?> record : records) {
            for (RecordComponent componente : record.getRecordComponents()) {
                if (componente.getType() != BigDecimal.class) {
                    continue;
                }
                decimais++;
                String nome = record.getSimpleName() + "." + componente.getName();

                // o @Schema não aceita RECORD_COMPONENT como alvo: o compilador o leva
                // para o campo, o acessor e o parâmetro do construtor. O campo é o que o
                // Jackson e o springdoc leem
                Field campo = record.getDeclaredField(componente.getName());

                if (!campo.isAnnotationPresent(DecimalTexto.class)) {
                    problemas.add(nome + " sem @DecimalTexto");
                }

                Schema schema = campo.getAnnotation(Schema.class);
                if (schema == null
                    || !"string".equals(schema.type())
                    || !"decimal".equals(schema.format())) {
                    problemas.add(nome + " sem @Schema(type = \"string\", format = \"decimal\")");
                }
            }
        }

        assertThat(decimais).as("campos BigDecimal conferidos").isPositive();
        assertThat(problemas).isEmpty();
    }

    private static List<Class<?>> recordsDoPacote() throws ClassNotFoundException {
        ClassPathScanningCandidateComponentProvider scanner =
            new ClassPathScanningCandidateComponentProvider(false) {
                @Override
                protected boolean isCandidateComponent(
                    org.springframework.beans.factory.annotation.AnnotatedBeanDefinition definicao
                ) {
                    return definicao.getMetadata().isIndependent();
                }
            };
        scanner.addIncludeFilter(new AssignableTypeFilter(Record.class));

        List<Class<?>> records = new ArrayList<>();
        for (BeanDefinition definicao : scanner.findCandidateComponents(
            DecimalTexto.class.getPackageName()
        )) {
            records.add(Class.forName(definicao.getBeanClassName()));
        }
        return records;
    }
}
