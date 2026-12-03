package br.com.criptovision.repository;

import br.com.criptovision.dto.AportePorMoedaProjection;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface TransacaoRepository extends JpaRepository<Transacao, Long> {

    List<Transacao> findAllByUsuarioOrderByDataAscIdAsc(
        Usuario usuario
    );

    // uma página do histórico, com filtros opcionais (null = sem filtro). A ordem vem
    // do Pageable; o índice (usuario_id, data, id) da V6 atende o filtro e a ordem
    @Query("""
        SELECT t FROM Transacao t
        WHERE t.usuario = :usuario
          AND (:ticker IS NULL OR t.ticker = :ticker)
          AND (:tipo IS NULL OR t.tipo = :tipo)
          AND (:de IS NULL OR t.data >= :de)
          AND (:ate IS NULL OR t.data < :ate)
        """)
    Page<Transacao> buscarPagina(
        @Param("usuario") Usuario usuario,
        @Param("ticker") String ticker,
        @Param("tipo") TipoTransacao tipo,
        @Param("de") LocalDateTime de,
        @Param("ate") LocalDateTime ate,
        Pageable pageable
    );

    Optional<Transacao> findByIdAndUsuario(
        Long id,
        Usuario usuario
    );

    boolean existsByIdAndUsuario(
        Long id,
        Usuario usuario
    );

    // exclusão de conta: um DELETE só, sem carregar as transações
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM Transacao t WHERE t.usuario = :usuario")
    int excluirTodasDoUsuario(@Param("usuario") Usuario usuario);

    // calcula o total de dólares aportados (valor das compras mais as taxas), por moeda
    @Query("""
        SELECT
            t.ticker AS ticker,
            SUM(t.quantidade * t.precoUnitario + t.taxa) AS totalAportado
        FROM Transacao t
        WHERE t.tipo = :tipo
          AND t.usuario = :usuario
        GROUP BY t.ticker
        """)
    List<AportePorMoedaProjection> calcularTotalAportadoPorMoeda(
        @Param("tipo") TipoTransacao tipo,
        @Param("usuario") Usuario usuario
    );

}
