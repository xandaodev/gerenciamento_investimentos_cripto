package br.com.criptovision.cambio.repository;

import br.com.criptovision.cambio.model.CambioPtax;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CambioPtaxRepository extends JpaRepository<CambioPtax, LocalDate> {

    /** O boletim mais recente gravado. */
    Optional<CambioPtax> findFirstByOrderByDataDesc();

    /** O último boletim até a data, inclusive: a PTAX válida naquela data. */
    Optional<CambioPtax> findFirstByDataLessThanEqualOrderByDataDesc(LocalDate data);

    /** O último boletim antes da data: a base da variação. */
    Optional<CambioPtax> findFirstByDataLessThanOrderByDataDesc(LocalDate data);

    /** Os boletins de {@code de} a {@code ate}, inclusive, em ordem de data. */
    List<CambioPtax> findByDataBetweenOrderByData(LocalDate de, LocalDate ate);

    @Query("SELECT c.data FROM CambioPtax c WHERE c.data IN :datas")
    List<LocalDate> datasJaGravadas(@Param("datas") Collection<LocalDate> datas);
}
