package br.com.criptovision.precos.repository;

import br.com.criptovision.precos.model.PrecoDiario;
import br.com.criptovision.precos.model.TickerEmUso;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PrecoDiarioRepository extends JpaRepository<PrecoDiario, PrecoDiario.Chave> {

    /**
     * Cada ticker usado em alguma transação, de qualquer usuário, com a data da primeira
     * transação dele. É a única consulta de transações sem filtro de usuário, de propósito:
     * o preço diário é dado de mercado, compartilhado, e o resultado não diz de quem é cada
     * transação nem quantas há.
     */
    @Query("""
        SELECT new br.com.criptovision.precos.model.TickerEmUso(t.ticker, MIN(t.data))
        FROM Transacao t
        WHERE t.ticker IS NOT NULL AND t.data IS NOT NULL
        GROUP BY t.ticker
        """)
    List<TickerEmUso> tickersEmUso();

    @Query("SELECT MIN(p.id.data) FROM PrecoDiario p WHERE p.id.ticker = :ticker")
    Optional<LocalDate> primeiraData(@Param("ticker") String ticker);

    @Query("SELECT MAX(p.id.data) FROM PrecoDiario p WHERE p.id.ticker = :ticker")
    Optional<LocalDate> ultimaData(@Param("ticker") String ticker);

    @Query("SELECT p.id.data FROM PrecoDiario p WHERE p.id.ticker = :ticker AND p.id.data IN :datas")
    List<LocalDate> datasJaGravadas(@Param("ticker") String ticker, @Param("datas") Collection<LocalDate> datas);

    /** Os fechamentos do ticker de {@code de} a {@code ate}, inclusive, em ordem de data. */
    @Query("""
        SELECT p FROM PrecoDiario p
        WHERE p.id.ticker = :ticker AND p.id.data BETWEEN :de AND :ate
        ORDER BY p.id.data
        """)
    List<PrecoDiario> fechamentosEntre(
        @Param("ticker") String ticker,
        @Param("de") LocalDate de,
        @Param("ate") LocalDate ate
    );
}
