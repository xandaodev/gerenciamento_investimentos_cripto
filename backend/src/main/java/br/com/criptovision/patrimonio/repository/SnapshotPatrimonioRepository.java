package br.com.criptovision.patrimonio.repository;

import br.com.criptovision.patrimonio.model.SnapshotPatrimonio;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface SnapshotPatrimonioRepository
    extends JpaRepository<SnapshotPatrimonio, SnapshotPatrimonio.Chave> {

    /** Os snapshots do usuário de {@code de} a {@code ate}, inclusive, em ordem de data. */
    @Query("""
        SELECT s FROM SnapshotPatrimonio s
        WHERE s.id.usuarioId = :usuarioId AND s.id.data BETWEEN :de AND :ate
        ORDER BY s.id.data
        """)
    List<SnapshotPatrimonio> doUsuarioEntre(
        @Param("usuarioId") Long usuarioId,
        @Param("de") LocalDate de,
        @Param("ate") LocalDate ate
    );

    /**
     * Invalida o cache a partir de um dia: uma transação criada, editada ou excluída
     * muda o fechamento desse dia e de todos os seguintes. Chamado com o usuário
     * bloqueado, na mesma transação da mudança no histórico.
     */
    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM SnapshotPatrimonio s WHERE s.id.usuarioId = :usuarioId AND s.id.data >= :desde")
    int excluirAPartirDe(@Param("usuarioId") Long usuarioId, @Param("desde") LocalDate desde);

    /** Exclusão da conta: um DELETE só, sem carregar os snapshots. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM SnapshotPatrimonio s WHERE s.id.usuarioId = :usuarioId")
    int excluirTodosDoUsuario(@Param("usuarioId") Long usuarioId);
}
